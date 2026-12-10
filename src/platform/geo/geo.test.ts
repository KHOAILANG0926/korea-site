import { describe, expect, it } from 'vitest'
import { directionsUrl, distanceKm, distanceLabel, mapEmbedUrl, sortByDistance, validCoord } from './geo'

describe('geo', () => {
  it('서울-부산 거리는 약 325km', () => { const d = distanceKm({ lat: 37.5665, lng: 126.978 }, { lat: 35.1796, lng: 129.0756 }); expect(d).toBeGreaterThan(315); expect(d).toBeLessThan(335) })
  it('같은 지점은 0', () => { expect(distanceKm({ lat: 10, lng: 106 }, { lat: 10, lng: 106 })).toBe(0) })
  it('좌표 검사', () => { expect(validCoord(37.5, 127)).toBe(true); expect(validCoord(91, 0)).toBe(false); expect(validCoord(null, 1)).toBe(false); expect(validCoord(NaN, 1)).toBe(false) })
  it('거리 글자', () => { expect(distanceLabel(0.35)).toBe('350m'); expect(distanceLabel(3.14)).toBe('3.1km'); expect(distanceLabel(42.4)).toBe('42km') })
  it('가까운 순 정렬(좌표 없는 글은 뒤)', () => {
    const r = sortByDistance([{ id: 'far', lat: 35.18, lng: 129.07 }, { id: 'none' }, { id: 'near', lat: 37.57, lng: 126.98 }], { lat: 37.5665, lng: 126.978 })
    expect(r.map((x) => x.id)).toEqual(['near', 'far', 'none'])
  })
  it('길찾기·지도 주소', () => { expect(directionsUrl({ lat: 1, lng: 2 })).toContain('destination=1,2'); expect(mapEmbedUrl({ lat: 10, lng: 106 })).toContain('marker=10.00000%2C106.00000') })
})
