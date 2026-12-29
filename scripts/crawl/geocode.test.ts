import { afterEach, describe, expect, it, vi } from 'vitest'
import { findCoords, kakaoAddress, suggestAddresses } from '../../api/_lib/geocode.js'

// 카카오 → Google 순서(대표 2026-12-14). 번지까지 맞은 결과만 채택, 대략 위치·모호한 결과는 못 찾음.
const doc = (t: string, x = '127.1', y = '37.5') => ({ address_type: t, x, y, address_name: '서울 중구 세종대로 110' })
const stub = (kakao: unknown, google: unknown[] = []) => vi.stubGlobal('fetch', vi.fn(async (u: string) => u.includes('dapi.kakao.com')
  ? (kakao === 'down' ? { ok: false, status: 500 } : { ok: true, json: async () => ({ documents: kakao }) })
  : { ok: true, json: async () => ({ places: google }) }))
afterEach(() => vi.unstubAllGlobals())

describe('주소 → 좌표', () => {
  it('카카오: 도로명·지번 번지까지 맞은 결과만, 서로 다른 곳이 여럿이면 못 찾음', async () => {
    stub([doc('ROAD_ADDR')]); expect(await kakaoAddress('서울 중구 세종대로 110, 3층 (태평로1가)', 'k')).toMatchObject({ lat: 37.5, lng: 127.1 })
    stub([doc('REGION_ADDR'), doc('ROAD_ADDR')]); expect((await kakaoAddress('서울 중구 태평로1가 31', 'k')).lat).toBe(37.5)
    stub([doc('ROAD')]); expect(await kakaoAddress('서울 중구 세종대로', 'k')).toEqual({ error: 'not_found' })
    stub([doc('REGION')]); expect(await kakaoAddress('서울 중구', 'k')).toEqual({ error: 'not_found' })
    stub([doc('ROAD_ADDR'), doc('ROAD_ADDR', '129', '35')]); expect(await kakaoAddress('중앙로 1', 'k')).toEqual({ error: 'not_found' })
    expect(await kakaoAddress('서울 중구 세종대로 110', undefined)).toEqual({ error: 'unavailable' })
  })
  it('카카오가 못 찾거나 장애면 Google, 둘 다 열쇠 없으면 unavailable', async () => {
    const g = [{ location: { latitude: 35, longitude: 129 }, types: ['premise'] }]
    stub([doc('ROAD_ADDR')], g); expect(await findCoords('a 1', { kakaoKey: 'k', googleKey: 'g' })).toMatchObject({ by: 'kakao', lat: 37.5 })
    stub([], g); expect(await findCoords('a 1', { kakaoKey: 'k', googleKey: 'g' })).toMatchObject({ by: 'google', lat: 35 })
    stub('down', g); expect(await findCoords('a 1', { kakaoKey: 'k', googleKey: 'g' })).toMatchObject({ by: 'google' })
    stub('down', []); expect(await findCoords('a 1', { kakaoKey: 'k', googleKey: 'g' })).toEqual({ error: 'upstream_failed', status: 'kakao:500' }) // 장애 응답 번호를 함께 남김
    stub([], []); expect(await findCoords('a 1', { kakaoKey: 'k', googleKey: 'g' })).toEqual({ error: 'not_found' })
    expect(await findCoords('a 1', {})).toEqual({ error: 'unavailable' })
  })
  it('등록 화면 자동 완성: 번지까지 맞은 주소만 전체 주소로, 열쇠 없음·장애는 사유만', async () => {
    const full = { address_type: 'REGION_ADDR', x: '126.8', y: '37.5', address: { address_name: '서울 강서구 가양동 1', region_1depth_name: '서울' }, road_address: { address_name: '서울 강서구 예시로 1', building_name: '예시빌딩', region_1depth_name: '서울' } }
    stub([full, doc('REGION'), { ...full, road_address: null }])
    expect(await suggestAddresses('가양동 1', 'k')).toEqual({ items: [{ road: '서울 강서구 예시로 1', jibun: '서울 강서구 가양동 1', building: '예시빌딩', region: '서울', lat: 37.5, lng: 126.8 }, { road: '', jibun: '서울 강서구 가양동 1', building: '', region: '서울', lat: 37.5, lng: 126.8 }] })
    stub('down'); expect(await suggestAddresses('가양동 1', 'k')).toEqual({ error: 'upstream_failed' })
    expect(await suggestAddresses('가양동 1', undefined)).toEqual({ error: 'unavailable' })
  })
})
