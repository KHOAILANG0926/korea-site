// 위치 공통 계산(지도 서비스 키 없이 되는 것만): 좌표 검사·거리·길찾기·지도 보기 주소.
import { distanceKm } from './distance.mjs'
export { distanceKm }
export interface Coord { lat: number; lng: number }
export const validCoord = (lat: unknown, lng: unknown): boolean => typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

export const distanceLabel = (km: number): string => (km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)}m` : km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`)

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
/** 상세 화면에 끼워 넣는 지도(Google 지도, 키 불필요 — 대표 2026-12-20 OpenStreetMap에서 변경). */
export function mapEmbedUrl(c: Coord, zoom = 16): string {
  return `https://maps.google.com/maps?q=${c.lat.toFixed(5)},${c.lng.toFixed(5)}&z=${zoom}&output=embed`
}
