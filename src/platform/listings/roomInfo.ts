/** 방(다방 방식) 표시 글: 가격 한 줄('월세 300/35'), 동네 이름, 사진 묶음. 값은 올린 사람이 적은 것만 쓴다. */
import type { ExchangeRate, Listing } from '../data/types'
import { formatMoney, toVnd } from './wage'
import { krText } from './krTerms'
import { placeText } from './placeName'

type L = Pick<Listing, 'attrs' | 'price'>
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0 }
/** 금액 칸(만원)이 적힌 방인가 */
export const hasRoomPrice = (l: L) => num(l.attrs.deposit) > 0 || num(l.attrs.rent) > 0
/** 만원 숫자를 '300'·'4,000'·'1억 2,000'으로 */
export const manText = (man: number) => { const eok = Math.floor(man / 10000); const rest = man % 10000; return eok ? `${eok}억${rest ? ` ${rest.toLocaleString('en-US')}` : ''}` : man.toLocaleString('en-US') }
/** 가격 한 줄(한국 표기 그대로): 월세 300/35 · 전세 4,000. 금액 칸이 없으면 적힌 가격 글 */
export function roomPriceText(l: L, deal: (k: 'monthly' | 'jeonse') => string): string {
  if (!hasRoomPrice(l)) return l.price
  const d = num(l.attrs.deposit); const r = num(l.attrs.rent)
  return l.attrs.deal === 'jeonse' || !r ? `${deal('jeonse')} ${manText(d)}` : `${deal('monthly')} ${manText(d)}/${manText(r)}`
}
/** 베트남 동 환산(환율이 있을 때만): [보증금, 월세] */
export function roomVnd(l: L, rates: ExchangeRate[], locale: string): { deposit: string | null; rent: string | null } {
  const rate = rates.find((x) => x.currency === 'KRW'); const f = (man: number) => { const v = toVnd(man * 10000, rate); return v === null ? null : formatMoney(v, 'VND', locale) }
  return { deposit: f(num(l.attrs.deposit)), rent: f(num(l.attrs.rent)) }
}
/** 층 칸이 숫자뿐이면 말을 붙인다: '4' → '4층'·'Tầng 4'·'Floor 4'. 직접 적은 글('반지하' 등)은 null(다른 칸처럼 보임) */
export const floorText = (key: string, v: unknown, lang: string): string | null => { const n = key === 'floor' ? /^\s*(\d{1,2})\s*층?\s*$/.exec(String(v ?? ''))?.[1] : undefined; return !n ? null : lang === 'ko' ? `${n}층` : `${lang === 'vi' ? 'Tầng' : 'Floor'} ${n}` }
const metro = (w: string, city: string) => !!city && w.replace(/(특별시|광역시|특별자치시|시)$/, '') === city // '서울특별시'·'인천시' = 지역 칸의 '서울'·'인천'
/** 동네 이름: 주소의 시·군(없으면 지역 칸). '경기 안산시 단원구 …' → '안산시', '서울 관악구 …' → '서울 관악구' */
export function areaOf(l: Pick<Listing, 'address' | 'city'>): string {
  const w = l.address.trim().split(/\s+/)
  if (w.length >= 2 && /[시군]$/.test(w[1])) return w[1]
  if (w.length >= 2 && /구$/.test(w[1])) return `${metro(w[0], l.city) ? l.city : w[0]} ${w[1]}`
  return l.city
}
/** 카드에 보일 곳: 동네를 알면 동네, 역·동 이름만 적힌 글이면 '서울 화곡역' */
export function whereOf(l: Pick<Listing, 'address' | 'city'>): string {
  const area = areaOf(l); const a = l.address.trim()
  return a && area === l.city && a.length <= 30 && !a.startsWith(l.city) ? `${l.city} ${a}`.trim() : area
}
export const whereText = (l: Pick<Listing, 'address' | 'city'>, lang: string) => { const w = whereOf(l); return w === areaOf(l) ? krText(w, lang) : placeText(w, lang) }
/** 동네 버튼 이름: 시·군. 서울·부산처럼 구만 있는 곳은 시 하나로 묶는다(역 이름만 적힌 방과 '서울 관악구' 방이 다른 버튼으로 갈리지 않게) */
export const areaGroup = (l: Pick<Listing, 'address' | 'city'>): string => { const a = areaOf(l); return a === `${l.city} ${a.split(' ')[1]}` ? l.city : a }
/** 같은 날 올라온 글 안에서는 사진 있는 글을 먼저(날짜 순서는 그대로) */
export function photoFirst<X extends Pick<Listing, 'imageUrl' | 'attrs' | 'createdAt'>>(xs: X[]): X[] {
  const day = (l: X) => Math.floor((l.createdAt + 9 * 3600_000) / 86_400_000)
  return [...xs].sort((a, b) => day(b) - day(a) || Number(photosOf(b).length > 0) - Number(photosOf(a).length > 0))
}
/** 동네별 건수(많은 순) */
export function areaCounts(items: Pick<Listing, 'address' | 'city'>[]): [string, number][] {
  const m = new Map<string, number>(); for (const l of items) { const a = areaGroup(l); if (a) m.set(a, (m.get(a) ?? 0) + 1) }
  return [...m].sort((a, b) => b[1] - a[1])
}
export const PHOTO_MAX = 10
/** 올린 사진 전체(대표 사진이 맨 앞). 예전 글은 사진 한 장 */
export function photosOf(l: Pick<Listing, 'attrs' | 'imageUrl'>): string[] {
  const xs = Array.isArray(l.attrs.images) ? (l.attrs.images as unknown[]).filter((x): x is string => typeof x === 'string' && !!x) : []
  return xs.length ? xs : l.imageUrl ? [l.imageUrl] : []
}
