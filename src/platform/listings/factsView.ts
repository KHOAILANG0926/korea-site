// 커뮤니티 일자리의 정해진 칸(attrs.facts — 등록 입구 api/_lib/facts.js)을 화면 글자로 바꾼다. 카드·상세·메인·검색이 같이 쓴다(대표 2026-12-23 시안).
// 값이 없는 칸은 '미기재'로 두고 지어내지 않는다. 역·동네 이름은 한국어가 아닌 화면에서 로마자와 한글을 함께 보인다(placeName.ts).
import { registerMessages } from '../i18n'
import type { Listing } from '../data/types'
import { placeShort, placeText } from './placeName'

export interface JobHours { days: number[]; from: string; to: string }
export interface JobFactsRow {
  v: number; kind: string; station?: string; shop?: string; pay?: { unit?: string; min?: number; max?: number; note?: string; tax?: boolean }; days?: number[]; perWeek?: number; hours?: JobHours[]
  start?: string; end?: string; minMonths?: number; count?: number; gender?: string; korean?: string; topik?: number; exp?: string; contactBy?: string; notes?: number[]
}
export const factsOf = (l: Pick<Listing, 'attrs'>): JobFactsRow | null => { const f = l.attrs?.facts as JobFactsRow | undefined; return f && typeof f === 'object' && typeof f.kind === 'string' ? f : null }

/** 직종 이름: [베트남어(제목에 저장되는 글자 — jobi-app korea_fb_survey.JOB_KINDS와 같음), 영어]. 열쇠가 한국어 이름. */
export const KIND_NAMES: Record<string, readonly [string, string]> = {
  홀서빙: ['Phục vụ quán ăn', 'Restaurant server'], '주방 조리': ['Làm bếp', 'Cook'], '주방 보조': ['Phụ bếp, rửa bát', 'Kitchen helper'], '카페 음료': ['Nhân viên quán cà phê', 'Café staff'],
  '매장 직원': ['Nhân viên cửa hàng', 'Shop staff'], '공장 생산': ['Công nhân nhà máy', 'Factory worker'], '물류 창고': ['Kho hàng, bốc xếp', 'Warehouse'], 청소: ['Dọn dẹp, vệ sinh', 'Cleaning'],
  '호텔 객실 청소': ['Dọn phòng khách sạn', 'Hotel housekeeping'], 농장: ['Làm nông trại', 'Farm work'], 수산: ['Thủy sản', 'Fishery'], 건설: ['Xây dựng', 'Construction'], 용접: ['Thợ hàn', 'Welder'],
  '미용 네일': ['Làm tóc, nail', 'Hair & nails'], 배달: ['Giao hàng', 'Delivery'], 사무: ['Nhân viên văn phòng', 'Office'], '통역 번역': ['Phiên dịch, biên dịch', 'Interpreter'],
  '식당 직원': ['Nhân viên quán ăn', 'Restaurant staff'], '직원 모집': ['Tuyển nhân viên', 'Staff wanted'],
}
const pick = (lang: string) => (lang === 'vi' ? 0 : lang === 'en' ? 1 : -1)
export const kindName = (kind: string, lang: string): string => { const i = pick(lang); return i < 0 ? kind : KIND_NAMES[kind]?.[i as 0 | 1] ?? kind }
const BY_VI = new Map(Object.entries(KIND_NAMES).map(([ko, [vi]]) => [vi, ko]))
/** 저장된 제목 '직종 – 곳'을 화면 언어로. 정해진 모양이 아니면 null(다른 글 — 기존 번역 방식). */
export function factTitle(title: string, lang: string): string | null {
  const i = title.indexOf(' – '); const ko = i > 0 ? BY_VI.get(title.slice(0, i)) : undefined; return ko ? `${kindName(ko, lang)} – ${placeShort(title.slice(i + 3), lang)}` : null
}

registerMessages({
  ko: { 'fact.none': '미기재', 'fact.noDays': '요일 미기재', 'fact.noHours': '시간 미기재', 'fact.noShop': '가게 이름 미기재', 'fact.near': '{s} 근처', 'fact.noSpot': '자세한 위치 미기재', 'fact.close': '마감', 'fact.perWeek': '주 {n}일', 'fact.tax': '3.3% 공제', 'fact.period': '기간', 'fact.gender': '성별', 'fact.exp': '경력', 'fact.contactBy': '연락 받는 분', 'fact.nearNote': '가게 주소가 글에 없어 역 위치를 보여 드립니다. 정확한 장소는 연락해서 확인하세요.', 'fact.toStation': '역까지 길찾기', 'fact.exactLegend': '가게 위치', 'fact.nearLegend': '역 근처(가게 위치 아님)', 'fact.original': '원문 보기', 'fact.call': '전화하기', 'fact.people': '{n}명', 'fact.months': '{n}개월 이상', 'fact.topik': 'TOPIK {n}급',
    'fact.gender.female': '여성', 'fact.gender.male': '남성', 'fact.gender.any': '남녀 무관', 'fact.korean.none': '한국어 몰라도 됨', 'fact.korean.basic': '한국어 기초', 'fact.korean.mid': '한국어 대화 가능', 'fact.korean.high': '한국어 잘하는 분', 'fact.exp.need': '경력 필요', 'fact.exp.prefer': '경력 우대', 'fact.exp.none': '경력 없어도 됨', 'fact.contactBy.ko': '한국인', 'fact.contactBy.vi': '베트남인' },
  vi: { 'fact.none': 'Chưa ghi', 'fact.noDays': 'Chưa ghi ngày làm', 'fact.noHours': 'Chưa ghi giờ làm', 'fact.noShop': 'Chưa ghi tên quán', 'fact.near': 'Gần {s}', 'fact.noSpot': 'chưa ghi địa chỉ cụ thể', 'fact.close': 'đóng cửa', 'fact.perWeek': '{n} ngày/tuần', 'fact.tax': 'trừ thuế 3,3%', 'fact.period': 'Thời gian làm', 'fact.gender': 'Giới tính', 'fact.exp': 'Kinh nghiệm', 'fact.contactBy': 'Người nghe máy', 'fact.nearNote': 'Tin không ghi địa chỉ quán nên bản đồ chỉ vị trí ga. Hãy liên hệ để hỏi địa điểm chính xác.', 'fact.toStation': 'Chỉ đường đến ga', 'fact.exactLegend': 'Vị trí quán', 'fact.nearLegend': 'Gần ga (không phải vị trí quán)', 'fact.original': 'Xem bản gốc', 'fact.call': 'Gọi điện', 'fact.people': '{n} người', 'fact.months': 'Từ {n} tháng trở lên', 'fact.topik': 'TOPIK {n}',
    'fact.gender.female': 'Nữ', 'fact.gender.male': 'Nam', 'fact.gender.any': 'Nam/Nữ', 'fact.korean.none': 'Không cần tiếng Hàn', 'fact.korean.basic': 'Tiếng Hàn cơ bản', 'fact.korean.mid': 'Giao tiếp tiếng Hàn được', 'fact.korean.high': 'Giỏi tiếng Hàn', 'fact.exp.need': 'Cần kinh nghiệm', 'fact.exp.prefer': 'Ưu tiên có kinh nghiệm', 'fact.exp.none': 'Không cần kinh nghiệm', 'fact.contactBy.ko': 'Người Hàn', 'fact.contactBy.vi': 'Người Việt' },
  en: { 'fact.none': 'Not stated', 'fact.noDays': 'Days not stated', 'fact.noHours': 'Hours not stated', 'fact.noShop': 'Shop name not stated', 'fact.near': 'Near {s}', 'fact.noSpot': 'exact place not stated', 'fact.close': 'closing', 'fact.perWeek': '{n} days/week', 'fact.tax': '3.3% tax deducted', 'fact.period': 'Period', 'fact.gender': 'Gender', 'fact.exp': 'Experience', 'fact.contactBy': 'Contact speaks as', 'fact.nearNote': 'The post has no shop address, so the map shows the station. Ask the contact for the exact place.', 'fact.toStation': 'Directions to the station', 'fact.exactLegend': 'Shop location', 'fact.nearLegend': 'Near a station (not the shop)', 'fact.original': 'Show original', 'fact.call': 'Call', 'fact.people': '{n}', 'fact.months': '{n}+ months', 'fact.topik': 'TOPIK {n}',
    'fact.gender.female': 'Women', 'fact.gender.male': 'Men', 'fact.gender.any': 'Any gender', 'fact.korean.none': 'No Korean needed', 'fact.korean.basic': 'Basic Korean', 'fact.korean.mid': 'Conversational Korean', 'fact.korean.high': 'Fluent Korean', 'fact.exp.need': 'Experience required', 'fact.exp.prefer': 'Experience preferred', 'fact.exp.none': 'No experience needed', 'fact.contactBy.ko': 'Korean', 'fact.contactBy.vi': 'Vietnamese' },
})
type T = (k: string, v?: Record<string, string | number>) => string

const DAYS: Record<string, string[]> = { ko: ['월', '화', '수', '목', '금', '토', '일'], vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
/** 요일 번호(1=월) → '월·목·금·토', 이어진 셋 이상은 '월~금'. */
export function daysText(days: number[] | undefined, lang: string): string {
  if (!days?.length) return ''
  const n = DAYS[lang] ?? DAYS.en; const runs: number[][] = []
  for (const d of days) { const r = runs[runs.length - 1]; if (r && r[r.length - 1] === d - 1) r.push(d); else runs.push([d]) }
  return runs.map((r) => (r.length > 2 ? `${n[r[0] - 1]}~${n[r[r.length - 1] - 1]}` : r.map((d) => n[d - 1]).join('·'))).join('·')
}
/** 근무시간 줄. 요일마다 다르면 요일을 앞에 붙인다. */
export const hoursLines = (f: JobFactsRow, lang: string, t: T): string[] =>
  (f.hours ?? []).map((h) => `${(f.hours!.length > 1 && daysText(h.days, lang)) ? `${daysText(h.days, lang)} ` : ''}${h.from}~${h.to === 'close' ? t('fact.close') : h.to}`)
export const workDaysText = (f: JobFactsRow, lang: string, t: T): string => [f.perWeek && f.perWeek !== f.days?.length ? t('fact.perWeek', { n: f.perWeek }) : '', daysText(f.days, lang)].filter(Boolean).join(' · ')
/** 카드 한 줄: 요일 · 시간. 요일이 시간 줄에 이미 붙어 있으면 되풀이하지 않는다. */
export const whenText = (f: JobFactsRow, lang: string, t: T): string => {
  const hours = hoursLines(f, lang, t).join(' / '); const inHours = (f.hours?.length ?? 0) > 1 && f.hours!.every((h) => h.days?.length)
  return [inHours ? '' : workDaysText(f, lang, t) || t('fact.noDays'), hours || t('fact.noHours')].filter(Boolean).join(' · ')
}
export const koreanText = (f: JobFactsRow, t: T): string => [f.korean ? t(`fact.korean.${f.korean}`) : '', f.topik ? t('fact.topik', { n: f.topik }) : ''].filter(Boolean).join(' · ')
const day = (s: string, lang: string) => new Date(`${s}T00:00:00`).toLocaleDateString(lang, { month: 'numeric', day: 'numeric' })
export const periodText = (f: JobFactsRow, lang: string, t: T): string => (f.start || f.end ? `${f.start ? day(f.start, lang) : ''}~${f.end ? day(f.end, lang) : ''}` : f.minMonths ? t('fact.months', { n: f.minMonths }) : '')

/** 위치 표시: exact = 가게 위치 확인(빨간 핀), near = 역 이름만(파란 원 — 좌표가 있어도 가게 위치가 아님), none = 동네·도시만. */
export function spotOf(l: Pick<Listing, 'attrs' | 'address' | 'lat' | 'lng'>, lang: string, t: T): { type: 'exact' | 'near' | 'none'; text: string } {
  const near = typeof l.attrs.near === 'string' ? l.attrs.near : ''; const f = factsOf(l); const p = (s: string) => placeText(s, lang)
  if (l.lat != null && !near) return { type: 'exact', text: p((typeof l.attrs.found_address === 'string' && l.attrs.found_address) || l.address) }
  const st = near || f?.station || ''; return st ? { type: 'near', text: t('fact.near', { s: p(st) }) } : { type: 'none', text: [p(l.address), t('fact.noSpot')].filter(Boolean).join(' · ') }
}
/** 카드에 붙이는 짧은 조건. */
export const factTags = (f: JobFactsRow, lang: string, t: T): string[] => [f.gender && f.gender !== 'any' ? t(`fact.gender.${f.gender}`) : '', koreanText(f, t), f.exp && f.exp !== 'none' ? t(`fact.exp.${f.exp}`) : '', periodText(f, lang, t)].filter(Boolean)
/** 위 칸에 없는 내용이 든 원문 줄. 번역문은 줄이 하나씩 맞을 때만 같은 자리를 쓴다. 고른 줄이 없으면 빈 목록. */
export function noteLines(f: JobFactsRow, desc: string, tr?: string): string[] {
  const split = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean); const a = split(desc); const b = tr === undefined ? a : split(tr); const use = b.length === a.length ? b : a
  return (f.notes ?? []).map((i) => use[i]).filter(Boolean).map((s) => s.replace(/^[^\p{L}\p{N}(“"']+/u, ''))
}
