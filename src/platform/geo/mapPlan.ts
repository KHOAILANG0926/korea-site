// 목록 지도의 표시 계획(대표 2026-12-20): 지도를 얼마나 확대했느냐에 따라 3단계로 묶는다.
//   ① 전국(낮은 확대) → 시·도별 숫자 표시  ② 시·도(중간) → 시·군·구별 숫자 표시  ③ 동네(높은 확대) → 거리 묶음 → 빨간 핀.
// 숫자 표시는 '그 지역에 몇 건'이라는 글자일 뿐 위치가 아니다(대략 위치에 핀을 찍지 않는다). 핀은 좌표가 확인된 공고에만.
// 첫 화면 범위는 나라마다 한 줄(MAP_VIEWS) — 나라를 늘릴 때 이 표에 한 줄만 더한다.
import { validCoord, type Coord } from './geo'

export type Bounds = [[number, number], [number, number]]
/** 나라별 첫 화면 범위(남서, 북동). 한국 = 휴전선 위 ~ 제주, 서해 ~ 동해(울릉도 포함). */
export const MAP_VIEWS: Record<string, Bounds> = { KR: [[33.1, 124.6], [38.65, 130.95]] }
export const mapViewOf = (country: string): Bounds => MAP_VIEWS[country] ?? MAP_VIEWS.KR

/** 확대 단계 경계(Leaflet 확대 수준). */
export const STAGE_SIGUNGU = 9
export const STAGE_PINS = 12
export type Stage = 'sido' | 'sigungu' | 'pins'
export const stageOf = (zoom: number): Stage => (zoom < STAGE_SIGUNGU ? 'sido' : zoom < STAGE_PINS ? 'sigungu' : 'pins')

/** 시·도 숫자 표시를 놓을 자리(글자 자리일 뿐 위치 정보가 아님). 수도권은 겹치지 않게 조금씩 벌렸다. */
export const SIDO_LABEL: Record<string, Coord> = {
  서울: { lat: 37.62, lng: 126.98 }, 인천: { lat: 37.45, lng: 126.45 }, 경기: { lat: 37.2, lng: 127.5 }, 강원: { lat: 37.75, lng: 128.35 },
  충북: { lat: 36.8, lng: 127.75 }, 충남: { lat: 36.55, lng: 126.75 }, 세종: { lat: 36.6, lng: 127.25 }, 대전: { lat: 36.3, lng: 127.43 },
  전북: { lat: 35.75, lng: 127.1 }, 전남: { lat: 34.85, lng: 126.9 }, 광주: { lat: 35.16, lng: 126.85 }, 경북: { lat: 36.4, lng: 128.75 },
  대구: { lat: 35.87, lng: 128.6 }, 경남: { lat: 35.3, lng: 128.25 }, 울산: { lat: 35.55, lng: 129.32 }, 부산: { lat: 35.15, lng: 129.07 },
  제주: { lat: 33.38, lng: 126.55 },
}
const SIDO_LONG: [RegExp, string][] = [
  [/^서울/, '서울'], [/^부산/, '부산'], [/^대구/, '대구'], [/^인천/, '인천'], [/^광주/, '광주'], [/^대전/, '대전'], [/^울산/, '울산'], [/^세종/, '세종'],
  [/^경기/, '경기'], [/^강원/, '강원'], [/^충청?북|^충북/, '충북'], [/^충청?남|^충남/, '충남'], [/^전라?북|^전북/, '전북'], [/^전라?남|^전남/, '전남'],
  [/^경상?북|^경북/, '경북'], [/^경상?남|^경남/, '경남'], [/^제주/, '제주'],
]
/** 공고의 시·도 짧은 이름: 지역 칸(수집기가 짧은 이름으로 씀)이 먼저, 없으면 주소 첫 낱말. 모르면 ''. */
export function sidoOf(city: string, address: string): string {
  for (const s of [city, address.trim().split(/\s+/)[0] ?? '']) { const hit = SIDO_LONG.find(([re]) => re.test(s.trim())); if (hit) return hit[1] }
  return ''
}
/** 주소의 시·군·구(시·도 다음 낱말 중 시·군·구로 끝나는 첫 낱말). 세종처럼 없으면 ''. */
export function sigunguOf(address: string): string {
  const w = address.trim().split(/\s+/)
  return w.slice(1, 3).find((x) => /[시군구]$/.test(x) && !/특별시$|광역시$|자치시$/.test(x)) ?? ''
}

export interface MapItem { id: string; title: string; lat?: number | null; lng?: number | null; city: string; address: string }
export interface Bubble { key: string; label: string; count: number; at: Coord; ids: string[] }

const located = (items: MapItem[]) => items.filter((i) => validCoord(i.lat, i.lng)) as (MapItem & Coord)[]
const centerOf = (xs: Coord[]): Coord => ({ lat: xs.reduce((s, x) => s + x.lat, 0) / xs.length, lng: xs.reduce((s, x) => s + x.lng, 0) / xs.length })

/** ① 시·도별 숫자(좌표가 확인된 공고만 센다 — 핀 단계와 숫자가 맞게). 시·도를 모르면 묶음에서 뺀다. */
export function sidoBubbles(items: MapItem[]): Bubble[] {
  const g = new Map<string, (MapItem & Coord)[]>()
  for (const i of located(items)) { const s = sidoOf(i.city, i.address); if (s) g.set(s, [...(g.get(s) ?? []), i]) }
  return [...g].map(([s, xs]) => ({ key: `sido:${s}`, label: s, count: xs.length, at: SIDO_LABEL[s] ?? centerOf(xs), ids: xs.map((x) => x.id) }))
}
/** ② 시·군·구별 숫자. 표시 자리는 그 지역 공고 좌표의 가운데. 시·군·구를 모르면 시·도 이름으로 묶는다(세종 등). */
export function sigunguBubbles(items: MapItem[]): Bubble[] {
  const g = new Map<string, (MapItem & Coord)[]>()
  for (const i of located(items)) { const s = sidoOf(i.city, i.address); const k = `${s}|${sigunguOf(i.address) || s}`; if (s) g.set(k, [...(g.get(k) ?? []), i]) }
  return [...g].map(([k, xs]) => ({ key: `sgg:${k}`, label: k.split('|')[1], count: xs.length, at: centerOf(xs), ids: xs.map((x) => x.id) }))
}

/** ③ 같은 좌표는 핀 하나(건물에 공고 여럿), 화면에서 가까운 핀은 격자 칸 단위로 묶는다. project = 좌표 → 화면 점. */
export type PinPlan = { kind: 'pin'; key: string; at: Coord; items: MapItem[] } | { kind: 'cluster'; key: string; at: Coord; count: number; items: MapItem[] }
export function pinPlan(items: MapItem[], project: (c: Coord) => { x: number; y: number }, cell = 56): PinPlan[] {
  const same = new Map<string, (MapItem & Coord)[]>()
  for (const i of located(items)) { const k = `${i.lat.toFixed(6)},${i.lng.toFixed(6)}`; same.set(k, [...(same.get(k) ?? []), i]) }
  const cells = new Map<string, (MapItem & Coord)[][]>()
  for (const grp of same.values()) { const p = project(grp[0]); const k = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`; cells.set(k, [...(cells.get(k) ?? []), grp]) }
  return [...cells].map(([k, grps]) => grps.length === 1
    ? { kind: 'pin' as const, key: `pin:${k}`, at: { lat: grps[0][0].lat, lng: grps[0][0].lng }, items: grps[0] }
    : { kind: 'cluster' as const, key: `cl:${k}`, at: centerOf(grps.flat()), count: grps.flat().length, items: grps.flat() })
}

/** 숫자 표시가 화면에서 겹치면 서로 밀어낸다(표시는 글자 자리일 뿐이라 옮겨도 위치를 속이지 않음). 점 = 화면 좌표, 돌려주는 값도 화면 좌표. */
export interface LabelBox { x: number; y: number; w: number; h: number }
export function spreadLabels(boxes: LabelBox[], gap = 3, rounds = 40): { x: number; y: number }[] {
  const p = boxes.map((b) => ({ ...b }))
  for (let r = 0; r < rounds; r++) {
    let moved = false
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const a = p[i]; const b = p[j]
      const ox = (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x); const oy = (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y)
      if (ox <= 0 || oy <= 0) continue
      moved = true
      if (oy <= ox) { const d = (oy / 2) * (a.y <= b.y ? 1 : -1); a.y -= d; b.y += d } else { const d = (ox / 2) * (a.x <= b.x ? 1 : -1); a.x -= d; b.x += d }
    }
    if (!moved) break
  }
  return p.map(({ x, y }) => ({ x, y }))
}
/** 숫자 표시 크기 어림(글자 수 기준, CSS .lm-bubble와 맞춤). */
export const bubbleSize = (label: string, count: number): { w: number; h: number } => ({ w: 26 + label.length * 11 + count.toLocaleString().length * 8, h: 24 })
