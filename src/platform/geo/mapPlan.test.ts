import { describe, expect, it } from 'vitest'
import { mapViewOf, pinPlan, sidoBubbles, sidoOf, sigunguBubbles, sigunguOf, spreadLabels, stageOf } from './mapPlan'

const it0 = (id: string, lat: number | null, lng: number | null, city: string, address: string) => ({ id, title: id, lat, lng, city, address })
const jobs = [
  it0('a', 37.27, 127.03, '경기', '경기도 수원시 영통구 광교로 1'), it0('b', 37.2, 126.83, '경기', '경기도 화성시 남양읍 2'),
  it0('c', 37.2, 126.83, '경기', '경기도 화성시 남양읍 2'), it0('d', 37.5, 127.03, '', '서울특별시 강남구 테헤란로 3'),
  it0('e', null, null, '부산', '부산광역시 해운대구 4'), it0('f', 36.48, 127.29, '세종', '세종특별자치시 한누리대로 5'),
]

describe('목록 지도 표시 계획', () => {
  it('확대 단계: 전국 → 시·군·구 → 핀', () => { expect(stageOf(7)).toBe('sido'); expect(stageOf(9)).toBe('sigungu'); expect(stageOf(12)).toBe('pins') })
  it('첫 화면은 나라 범위, 없는 나라는 한국', () => { expect(mapViewOf('KR')[0][0]).toBeLessThan(33.5); expect(mapViewOf('VN')).toEqual(mapViewOf('KR')) })
  it('시·도: 지역 칸 먼저, 없으면 주소 첫 낱말', () => { expect(sidoOf('경기', '')).toBe('경기'); expect(sidoOf('', '서울특별시 강남구')).toBe('서울'); expect(sidoOf('', '충청남도 천안시')).toBe('충남'); expect(sidoOf('', '어딘가')).toBe('') })
  it('시·군·구: 광역시·특별자치시 이름은 아님', () => { expect(sigunguOf('경기도 화성시 남양읍')).toBe('화성시'); expect(sigunguOf('서울특별시 강남구')).toBe('강남구'); expect(sigunguOf('세종특별자치시 한누리대로')).toBe('') })
  it('① 시·도 숫자는 좌표가 확인된 공고만 센다(부산 좌표 없음 → 없음)', () => {
    const b = Object.fromEntries(sidoBubbles(jobs).map((x) => [x.label, x.count]))
    expect(b).toEqual({ 경기: 3, 서울: 1, 세종: 1 })
  })
  it('② 시·군·구 숫자, 시·군·구 없는 세종은 시·도 이름', () => {
    const b = Object.fromEntries(sigunguBubbles(jobs).map((x) => [x.label, x.count]))
    expect(b).toEqual({ 수원시: 1, 화성시: 2, 강남구: 1, 세종: 1 })
  })
  it('③ 같은 좌표는 핀 하나에 공고 여럿, 화면에서 가까운 핀은 묶음', () => {
    const far = pinPlan(jobs, (c) => ({ x: c.lng * 100000, y: c.lat * 100000 }))
    expect(far.find((p) => p.items.some((i) => i.id === 'b'))).toMatchObject({ kind: 'pin' })
    expect(far.find((p) => p.items.some((i) => i.id === 'b'))?.items.map((i) => i.id)).toEqual(['b', 'c'])
    const near = pinPlan(jobs, () => ({ x: 1, y: 1 }))
    expect(near).toHaveLength(1); expect(near[0]).toMatchObject({ kind: 'cluster', count: 5 })
  })
})

describe('숫자 표시 겹침 풀기', () => {
  it('겹친 표시는 서로 떨어지고, 안 겹친 표시는 그대로', () => {
    const r = spreadLabels([{ x: 0, y: 0, w: 50, h: 24 }, { x: 10, y: 5, w: 50, h: 24 }, { x: 300, y: 300, w: 50, h: 24 }])
    const overlap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 50 && Math.abs(a.y - b.y) < 24
    expect(overlap(r[0], r[1])).toBe(false); expect(r[2]).toEqual({ x: 300, y: 300 })
  })
})
