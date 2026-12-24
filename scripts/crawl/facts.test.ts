import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanFacts, isPart, JOB_KINDS, payText } from '../../api/_lib/facts.js'
import { findShop, findStation, locateJob } from '../../api/_lib/place.js'
import { factTitle, KIND_NAMES } from '../../src/platform/listings/factsView'

describe('정해진 칸', () => {
  it('맞는 값은 담고 틀린 모양·범위는 그 칸만 버림(지어내지 않음)', () => {
    expect(cleanFacts({ kind: '홀서빙', station: '논현역', pay: { unit: 'hour', min: 11000, max: 13000, tax: true }, days: [6, 1, 1, 9], hours: [{ days: [], from: '18:00', to: 'close' }, { from: '25:00', to: '3' }], count: 0, gender: 'x', korean: 'mid', end: '2026-02-30x', notes: [2, -1, 2] }))
      .toEqual({ v: 1, kind: '홀서빙', station: '논현역', pay: { unit: 'hour', min: 11000, max: 13000, tax: true }, days: [1, 6], hours: [{ days: [], from: '18:00', to: 'close' }], korean: 'mid', notes: [2] })
    expect(cleanFacts({ kind: '마사지' })).toBeNull(); expect(cleanFacts({ kind: '배달', pay: { unit: 'hour', min: 110 } })).toEqual({ v: 1, kind: '배달' })
  })
  it('급여 글은 고용24와 같은 모양', () => {
    expect(payText({ unit: 'hour', min: 11000 })).toBe('시급 11,000원'); expect(payText({ unit: 'month', min: 3000000, max: 3500000 })).toBe('월급 3,000,000원 ~ 3,500,000원'); expect(payText({ note: 'nego' })).toBe('급여 협의'); expect(payText(undefined)).toBe('')
  })
  it('알바: 적혀 있거나 짧은 시간일 때만', () => {
    const h = (from: string, to: string) => ({ days: [], from, to })
    expect(isPart({}, '홀 알바 구함')).toBe(true); expect(isPart({ hours: [h('18:00', '23:00')] }, '')).toBe(true); expect(isPart({ hours: [h('08:30', '20:00')] }, '')).toBe(false)
    expect(isPart({ hours: [h('17:00', '02:00')], days: [5, 6, 7] }, '')).toBe(true); expect(isPart({ hours: [h('18:00', 'close')] }, '')).toBe(false); expect(isPart({}, '')).toBe(false)
  })
  it('직종 이름: 입구 목록과 화면 이름표가 같고, 저장된 제목을 화면 언어로 바꿈', () => {
    expect(Object.keys(KIND_NAMES)).toEqual(JOB_KINDS); expect(factTitle('Phục vụ quán ăn – 논현역', 'ko')).toBe('홀서빙 – 논현역'); expect(factTitle('주방 보조 모집', 'ko')).toBeNull()
    expect(cleanFacts({ kind: '직원 모집' })).toEqual({ v: 1, kind: '직원 모집' }); expect(factTitle('Tuyển nhân viên – 마곡역', 'ko')).toBe('직원 모집 – 마곡역')
  })
})

const doc = (place_name: string, address_name: string, x: number, y: number) => ({ place_name, address_name, x: String(x), y: String(y) })
const kakao = (answer: (q: string, u: URL) => unknown[] | number) => vi.stubGlobal('fetch', vi.fn(async (u: string) => { const url = new URL(u); const a = answer(url.searchParams.get('query')!, url); return typeof a === 'number' ? { ok: false, status: a } : { ok: true, json: async () => ({ documents: a }) } }))
afterEach(() => vi.unstubAllGlobals())
const cache = () => { const m = new Map<string, any>(); return { m, get: async (k: string) => m.get(k) ?? null, set: async (k: string, _a: string, g: any) => { m.set(k, g) } } }
const none = async () => ({ error: 'not_found' })

describe('위치 찾기: 번지 → 가게 이름 → 역 근처', () => {
  const st = [doc('논현역 7호선', '서울 강남구 논현동', 127.0215, 37.5111), doc('논현역 신분당선', '서울 강남구 논현동', 127.0216, 37.5108), doc('신논현역 9호선', '서울 강남구 논현동', 127.0252, 37.5046)]
  it('역: 같은 이름·같은 시도만, 다른 시도거나 후보가 갈리면 못 찾음', async () => {
    kakao((q, u) => { expect(u.searchParams.get('category_group_code')).toBe('SW8'); return q === '논현역' ? st : q === '효창공원역' ? [doc('효창공원앞역 6호선', '서울 용산구', 126.96, 37.53)] : [doc('시청역 1호선', '서울 중구', 126.97, 37.56), doc('시청역 부산1호선', '부산 연제구', 129.07, 35.17)] })
    expect(await findStation('논현역', '서울', 'k')).toMatchObject({ name: '논현역', lat: 37.5111 }); expect(await findStation('효창공원역', '서울', 'k')).toMatchObject({ name: '효창공원앞역' })
    expect(await findStation('논현역', '부산', 'k')).toEqual({ error: 'not_found' }); expect(await findStation('시청역', '부산', 'k')).toMatchObject({ lat: 35.17 })
  })
  it('가게: 역 1.5km 안에서 이름이 맞는 곳이 딱 한 곳일 때만, 역을 모르면 지점 이름까지 적힌 가게만', async () => {
    let docs = [doc('고담식당 강남점', '서울 강남구 역삼동 1', 127.03, 37.5)]; kakao(() => docs)
    expect(await findShop('고담식당', '서울', { lat: 37.5, lng: 127.02 }, 'k')).toMatchObject({ lat: 37.5, address: '서울 강남구 역삼동 1' }); expect(await findShop('고담식당', '서울', null, 'k')).toEqual({ error: 'not_found' })
    docs = [...docs, doc('고담식당 역삼점', '서울 강남구 역삼동 2', 127.04, 37.5)]; expect(await findShop('고담식당', '서울', { lat: 37.5, lng: 127.02 }, 'k')).toEqual({ error: 'not_found' })
  })
  it('가게를 못 찾으면 역 근처로 표시하고 역 위치는 다시 묻지 않음, 역도 없으면 찍지 않음', async () => {
    const c = cache(); let calls = 0; kakao((q) => { calls++; return q === '논현역' ? st : [] }); const ask = (o: object) => locateJob({ address: '논현역', lot: false, sido: '서울', ...o } as any, { locate: none, key: 'k', cache: c } as any)
    expect(await ask({ station: '논현역', shop: '없는가게' })).toMatchObject({ near: '논현역', lat: 37.5111, by: 'kakao' }); await ask({ station: '논현역' }); expect(calls).toBe(2)
    expect(await ask({})).toEqual({ error: 'not_found' })
  })
  it('열쇠 없음·검색 장애는 못 찾음과 구분(다음에 다시)', async () => {
    kakao(() => 429); const go = (key: string) => locateJob({ address: '', lot: false, station: '논현역', shop: '', sido: '서울' } as any, { locate: none, key, cache: cache() } as any)
    expect(await go('')).toEqual({ error: 'unavailable' }); expect(await go('k')).toMatchObject({ error: 'upstream_failed', status: 'kakao:429' })
  })
})
