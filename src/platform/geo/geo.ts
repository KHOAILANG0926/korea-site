// 위치 공통 계산(지도 서비스 키 없이 되는 것만): 좌표 검사·거리·길찾기·지도 보기 주소.
export interface Coord { lat: number; lng: number }
export const validCoord = (lat: unknown, lng: unknown): boolean => typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/** 두 지점 사이 거리(km, 지구 반지름 6371). */
export function distanceKm(a: Coord, b: Coord): number {
  const rad = (d: number) => (d * Math.PI) / 180; const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export const distanceLabel = (km: number): string => (km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)}m` : km < 9.95 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`)

/** 좌표가 있는 글을 기준점에서 가까운 순으로(좌표 없는 글은 뒤). */
export function sortByDistance<T extends { lat?: number | null; lng?: number | null }>(items: T[], from: Coord): (T & { km: number | null })[] {
  return items.map((i) => ({ ...i, km: validCoord(i.lat, i.lng) ? distanceKm(from, { lat: i.lat as number, lng: i.lng as number }) : null }))
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity))
}
/** 현재 위치 요청: 성공하면 ok, 거절·실패하거나 브라우저가 위치를 지원하지 않으면 fail 한 번만.
 *  (2026-12-13 운영 확인: `geolocation?.getCurrentPosition(…) ?? fail()`은 getCurrentPosition이 항상 undefined를 돌려줘 성공해도 '위치를 확인할 수 없음'이 같이 떴다.) */
export function requestPosition(geo: Pick<Geolocation, 'getCurrentPosition'> | undefined, ok: (c: Coord) => void, fail: () => void): void {
  if (!geo) { fail(); return }
  geo.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => fail())
}
/** Google 길찾기(키 불필요). */
export const directionsUrl = (c: Coord): string => `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`
/** 상세 화면에 끼워 넣는 지도(OpenStreetMap 공식 임베드, 키 불필요). */
export function mapEmbedUrl(c: Coord, span = 0.006): string {
  const bbox = [c.lng - span, c.lat - span, c.lng + span, c.lat + span].map((n) => n.toFixed(5)).join('%2C')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${c.lat.toFixed(5)}%2C${c.lng.toFixed(5)}`
}
