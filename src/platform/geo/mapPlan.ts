// 목록 지도의 표시 계획(대표 2026-12-20): 지역 이름·숫자 표시는 지도를 가리고 지역을 잘 모르는 이용자에게 도움이 안 돼 쓰지 않는다.
// 모든 확대 단계에서 빨간 점(핀)만 찍는다 — 같은 좌표는 핀 하나, 화면에서 가까운 핀은 격자 칸 단위로 묶어 핀 안에 숫자.
// 핀은 좌표가 확인된 공고에만. 역 이름만 있는 공고(near)는 핀이 아니라 '역 근처' 원으로 그린다(mapPins.ts, 대표 2026-12-23). 첫 화면 범위는 나라마다 한 줄(MAP_VIEWS).
import { validCoord, type Coord } from './geo'

export type Bounds = [[number, number], [number, number]]
/** 나라별 첫 화면 범위(남서, 북동). 한국 = 휴전선 위 ~ 제주, 서해 ~ 동해(울릉도 포함). */
export const MAP_VIEWS: Record<string, Bounds> = { KR: [[33.1, 124.6], [38.65, 130.95]] }
export const mapViewOf = (country: string): Bounds => MAP_VIEWS[country] ?? MAP_VIEWS.KR

export interface MapItem { id: string; title: string; lat?: number | null; lng?: number | null; near?: boolean }
export type PinPlan = { kind: 'pin'; key: string; at: Coord; items: MapItem[] } | { kind: 'cluster'; key: string; at: Coord; count: number; items: MapItem[] }

const centerOf = (xs: Coord[]): Coord => ({ lat: xs.reduce((s, x) => s + x.lat, 0) / xs.length, lng: xs.reduce((s, x) => s + x.lng, 0) / xs.length })
/** 같은 좌표는 핀 하나(건물에 공고 여럿), 화면에서 가까운 핀은 격자 칸 단위로 묶는다. project = 좌표 → 화면 점. */
export function pinPlan(items: MapItem[], project: (c: Coord) => { x: number; y: number }, cell = 56): PinPlan[] {
  const same = new Map<string, (MapItem & Coord)[]>()
  for (const i of items.filter((x) => validCoord(x.lat, x.lng)) as (MapItem & Coord)[]) { const k = `${i.lat.toFixed(6)},${i.lng.toFixed(6)}`; same.set(k, [...(same.get(k) ?? []), i]) }
  const cells = new Map<string, (MapItem & Coord)[][]>()
  for (const grp of same.values()) { const p = project(grp[0]); const k = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`; cells.set(k, [...(cells.get(k) ?? []), grp]) }
  return [...cells].map(([k, grps]) => grps.length === 1
    ? { kind: 'pin' as const, key: `pin:${k}`, at: { lat: grps[0][0].lat, lng: grps[0][0].lng }, items: grps[0] }
    : { kind: 'cluster' as const, key: `cl:${k}`, at: centerOf(grps.flat()), count: grps.flat().length, items: grps.flat() })
}
