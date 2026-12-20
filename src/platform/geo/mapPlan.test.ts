import { describe, expect, it } from 'vitest'
import { mapViewOf, pinPlan } from './mapPlan'

const j = (id: string, lat: number | null, lng: number | null) => ({ id, title: id, lat, lng })
const jobs = [j('a', 37.27, 127.03), j('b', 37.2, 126.83), j('c', 37.2, 126.83), j('d', 37.5, 127.03), j('e', null, null), j('f', 36.48, 127.29)]

describe('목록 지도 표시 계획(점만)', () => {
  it('첫 화면은 나라 범위, 없는 나라는 한국', () => { expect(mapViewOf('KR')[0][0]).toBeLessThan(33.5); expect(mapViewOf('VN')).toEqual(mapViewOf('KR')) })
  it('좌표 없는 공고는 핀이 없다', () => { expect(pinPlan(jobs, (c) => ({ x: c.lng * 1e5, y: c.lat * 1e5 })).flatMap((p) => p.items.map((i) => i.id))).not.toContain('e') })
  it('같은 좌표는 핀 하나에 공고 여럿', () => {
    const far = pinPlan(jobs, (c) => ({ x: c.lng * 1e5, y: c.lat * 1e5 }))
    const b = far.find((p) => p.items.some((i) => i.id === 'b'))
    expect(b).toMatchObject({ kind: 'pin' }); expect(b?.items.map((i) => i.id)).toEqual(['b', 'c'])
  })
  it('화면에서 가까운 핀은 숫자 하나로 묶음', () => { const near = pinPlan(jobs, () => ({ x: 1, y: 1 })); expect(near).toHaveLength(1); expect(near[0]).toMatchObject({ kind: 'cluster', count: 5 }) })
})
