// 병원 자료 읽기·거르기(화면 없이 시험 가능). 자료 = public/data/hospitals(scripts/hospitals/build.mjs가 만든 정적 파일).
import { distanceKm, type Coord } from '../../platform/geo/geo'
import { hasOwnPhoto } from './photos'
import { DAYS, DEPTS } from './text'
import type { Lang } from '../../platform/i18n'

export type Week = ([number, number] | 0)[]
export interface Hospital { id: string; name: string; en: string; kind: number; sido: string; gu: string; addr: string; tel: string; lat: number | null; lng: number | null; depts: number[]; hours: Week | null; er: boolean; langs: string[]; nations: string[]; reg: boolean }
interface Pack { gus: string[]; hours: (Week | 0)[]; rows: [string, string, number, number, string, string, number | null, number | null, number[], number, number, string, string, number][] }
export interface Index { asOf: string; total: number; intl: number; intlFiles: number; regions: { s: string; n: number; f: number; gu: [string, number, number, number][] }[] }

export const unpack = (p: Pack): Hospital[] => p.rows.map((r) => { const [sido, gu] = (p.gus[r[3]] ?? '|').split('|'); return { id: `${sido}|${r[0]}|${r[4]}`, name: r[0], en: r[1], kind: r[2], sido, gu, addr: r[4], tel: r[5], lat: r[6], lng: r[7], depts: r[8], hours: p.hours[r[9]] || null, er: r[10] === 1, langs: r[11] ? r[11].split(' ') : [], nations: r[12] ? r[12].split(' ') : [], reg: r[13] === 1 } })

/** 상세 주소에 쓰는 짧은 번호: 지역 순번 + 시도·이름·주소로 만든 값(자료를 새로 받아도 이름·주소가 같으면 그대로). */
export function pageId(h: Pick<Hospital, 'id' | 'sido'>, idx: Index): string {
  let a = 0xdeadbeef; let b = 0x41c6ce57; for (const c of h.id) { const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${idx.regions.findIndex((r) => r.s === h.sido)}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`
}
/** 상세 한 곳: 이미 읽은 파일 → 가벼운 외국인 환자 파일 → 그 지역 파일 순으로 찾는다. */
export async function findHospital(pid: string): Promise<Hospital | null> {
  const idx = await loadIndex(); const r = idx.regions[Number(pid.split('-')[0])]; if (!r) return null
  const hit = (a: Hospital[]) => a.find((h) => h.sido === r.s && pageId(h, idx) === pid) ?? null
  for (const names of [[...packs.keys()], filesFor(idx, '', '', null), filesFor(idx, r.s, '', null)]) { const h = names.length ? hit(await loadFiles(names)) : null; if (h) return h }
  return null
}
const cache = new Map<string, Promise<unknown>>()
const get = <T,>(name: string): Promise<T> => { let p = cache.get(name) as Promise<T> | undefined; if (!p) { p = fetch(`/data/hospitals/${name}.json`).then((r) => { if (!r.ok) throw new Error('load'); return r.json() as Promise<T> }); p.catch(() => cache.delete(name)); cache.set(name, p) } return p }
export const loadIndex = () => get<Index>('index')
const packs = new Map<string, Promise<Hospital[]>>()
const loadPack = (name: string) => { let p = packs.get(name); if (!p) { p = get<Pack>(name).then(unpack); p.catch(() => packs.delete(name)); packs.set(name, p) } return p }
/** 읽을 파일: 지역을 골랐으면 그 지역, 이름을 찾으면 전국, 아니면 외국인 환자를 받는 병원만(가벼움). */
const pieces = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}-${i}`)
export const filesFor = (idx: Index, region: string, q: string, near: Coord | null): string[] => {
  if (near) { const s = idx.regions.map((r, i) => ({ i, km: Math.min(...r.gu.map(([, , lat, lng]) => distanceKm(near, { lat, lng }))) })).sort((a, b) => a.km - b.km); return s.filter((x, k) => k === 0 || x.km < 12).flatMap((x) => pieces(`r${x.i}`, idx.regions[x.i].f)) }
  if (region) { const i = idx.regions.findIndex((r) => r.s === region); return i < 0 ? [] : pieces(`r${i}`, idx.regions[i].f) }
  return q.trim() && !deptOf(q) ? idx.regions.flatMap((r, i) => pieces(`r${i}`, r.f)) : pieces('intl', idx.intlFiles)
}
export const loadFiles = async (names: string[]) => (await Promise.all(names.map(loadPack))).flat()

/** 증상·과 이름으로 찾기: 정해진 말만(진단이 아니라 어느 과로 갈지). 없으면 병원 이름으로 찾는다. */
const WORDS: [RegExp, number][] = [
  [/^(감기|열|기침|배 ?아|배탈|설사|소화|속 ?쓰|cảm|sốt|ho\b|đau bụng|tiêu chảy|fever|cold|cough|stomach)/i, 0], [/^(아기|아이|애기|em bé|trẻ em|baby|child)/i, 1], [/^(임신|생리|mang thai|có thai|kinh nguyệt|pregnan)/i, 2],
  [/^(허리|무릎|어깨|뼈|발목|손목|골절|đau lưng|đau gối|đau vai|gãy|back pain|knee|shoulder|bone)/i, 3], [/^(피부|가려|두드러기|여드름|ngứa|nổi mẩn|mụn|rash|itch|skin)/i, 4], [/^(목 ?아|귀|콧물|코막|비염|đau họng|đau tai|sổ mũi|sore throat|ear)/i, 5], [/^(눈|đau mắt|eye)/i, 6], [/^(이빨|이 ?아|치아|충치|사랑니|잇몸|đau răng|răng|tooth|teeth)/i, 17],
]
const fold = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '')
export function deptOf(q: string): number | null {
  const s = q.trim(); if (!s) return null; const f = fold(s); const i = DEPTS.findIndex((d) => d.some((x) => fold(x) === f)); if (i >= 0) return i
  const w = WORDS.find(([re]) => re.test(s)); return w ? w[1] : null
}

export interface Picks { langs: string[]; depts: number[]; open: ('now' | 'sat' | 'sun' | 'night')[] }
export const NO_PICKS: Picks = { langs: [], depts: [], open: [] }
/** 한국 시각의 요일(0 = 월)과 분 */
export const koreaNow = (t = Date.now()) => { const d = new Date(t + 9 * 3600e3); return { day: (d.getUTCDay() + 6) % 7, min: d.getUTCHours() * 60 + d.getUTCMinutes() } }
export const openAt = (h: Hospital, day: number, min: number) => { const x = h.hours?.[day]; return !!x && min >= x[0] && min < x[1] }
export function fits(h: Hospital, p: Picks, now = koreaNow()): boolean {
  if (p.langs.length && !p.langs.some((l) => h.langs.includes(l) || h.nations.includes(l))) return false
  if (p.depts.length && !p.depts.some((d) => h.depts.includes(d))) return false
  return p.open.every((o) => (o === 'now' ? openAt(h, now.day, now.min) : o === 'sat' ? !!h.hours?.[5] : o === 'sun' ? !!h.hours?.[6] : h.er))
}
export const nameHit = (h: Hospital, q: string) => { const f = fold(q); return !f || fold(`${h.name} ${h.en} ${h.addr}`).includes(f) }
/** 앞에 둘 순서: 고른 언어가 확인된 곳 → 그 나라 환자 등록 → 나머지. 가까운 순이면 거리만. */
export const rankOf = (h: Hospital, langs: string[]) => (langs.length ? (langs.some((l) => h.langs.includes(l)) ? 0 : 1) : h.langs.length ? 0 : h.nations.length ? 1 : h.reg ? 2 : 3)
export function arrange(list: Hospital[], langs: string[], near: Coord | null): (Hospital & { km: number | null })[] {
  if (near) return list.map((h) => ({ ...h, km: h.lat !== null && h.lng !== null ? distanceKm(near, { lat: h.lat, lng: h.lng }) : null })).sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9))
  return list.map((h, i) => ({ h, i, r: rankOf(h, langs) })).sort((a, b) => a.r - b.r || Number(hasOwnPhoto(b.h)) - Number(hasOwnPhoto(a.h)) || a.i - b.i).map(({ h }) => ({ ...h, km: null }))
}

export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
/** '평일 09:00~18:00 · 토 09:00~13:00'. 요일마다 다르면 같은 시간끼리 묶는다. 적힌 날만. */
export function hoursText(w: Week | null, lang: Lang, weekday: string): string {
  if (!w) return ''
  const by = new Map<string, number[]>(); w.forEach((x, d) => { if (x) { const k = `${clock(x[0])}~${clock(x[1])}`; by.set(k, [...(by.get(k) ?? []), d]) } })
  return [...by].map(([k, ds]) => { const wk = ds.filter((d) => d < 5); const names = wk.length === 5 ? [weekday, ...ds.filter((d) => d > 4).map((d) => DAYS[lang][d])] : ds.map((d) => DAYS[lang][d]); return `${names.join('·')} ${k}` }).join(', ')
}

/** 쪽 번호 줄: 처음·끝과 지금 쪽 앞뒤, 사이가 비면 0(…). 폰에서도 한 줄(최대 7칸). */
export function pageNumbers(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, 0, pages]
  if (page >= pages - 3) return [1, 0, pages - 4, pages - 3, pages - 2, pages - 1, pages]
  return [1, 0, page - 1, page, page + 1, 0, pages]
}
