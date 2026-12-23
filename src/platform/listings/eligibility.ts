// 채용 대상 조건(원문 판독 결과 attrs.eligibility)으로 일자리 노출 순서·표시를 정한다. 판독은 등록 입구 한 곳(api/_lib/eligibility.js)이고,
// 구직자 비자 칸도 같은 규칙(readVisas)으로 읽는다. 공고를 빼지 않고 순서만 바꾼다. 사용자가 고른 조건(검색어·지역·칸·내 주변 순)이 먼저다.
import { readVisas, type Eligibility } from './eligibilityRead.mjs'
import type { Listing, Member } from '../data/types'

export type { Eligibility }
export const eligibilityOf = (l: Pick<Listing, 'attrs'>): Eligibility | null => {
  const e = l.attrs?.eligibility as Eligibility | undefined
  return e && typeof e === 'object' && Array.isArray(e.visas) ? e : null
}

export interface Viewer { nationality: string; visas: string[] }
export const viewerOf = (me: Pick<Member, 'nationality' | 'seeker'> | null | undefined): Viewer => ({ nationality: (me?.nationality ?? '').toUpperCase(), visas: readVisas(`비자 ${me?.seeker?.visa ?? ''}`) })

/** 점수가 클수록 앞. 베트남인 채용 명시 = 베트남인 모임(Facebook 그룹) 구인 글(대표 2026-12-23 '위로') > 베트남어 능력 요구 > 내 비자와 맞는 조건 > 외국인 가능 > 미기재(일반) > 한국 국적 필요(한국 국적자에게는 일반과 같음).
 *  베트남어 능력은 국적 조건이 아니라 따로 센다(베트남어 사용 구직자에게 맞는 공고). */
export function eligibilityScore(l: Pick<Listing, 'attrs'>, v: Viewer): number {
  const e = eligibilityOf(l); const community = l.attrs?.source_type === 'community'
  if (!e) return community ? 8 : 0
  if (e.level === 'korean_only') return v.nationality === 'KR' ? 0 : -1
  const visaMatch = v.visas.some((x) => e.visas.includes(x) || (e.eps && (x === 'E-9' || x === 'H-2')))
  return (e.level === 'vietnamese' || community ? 8 : 0) + (e.lang_vi ? 4 : 0) + (visaMatch ? 2 : 0) + (e.level === 'foreigner' ? 1 : 0)
}

/** 같은 점수 안에서는 원래 순서(최신순)를 지킨다. */
export const rankByEligibility = <T extends Pick<Listing, 'attrs'>>(items: T[], v: Viewer): T[] =>
  items.map((l, i) => ({ l, i, s: eligibilityScore(l, v) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.l)

/** 카드·상세에 보일 표시(글자 열쇠·값). 원문에 적힌 것만. */
export function eligibilityTags(l: Pick<Listing, 'attrs'>): { key: 'elig.vietnamese' | 'elig.langVi' | 'elig.foreigner' | 'elig.eps' | 'elig.koreanOnly' | 'elig.visa'; d?: string }[] {
  const e = eligibilityOf(l); if (!e) return []
  const out: ReturnType<typeof eligibilityTags> = []
  if (e.level === 'vietnamese') out.push({ key: 'elig.vietnamese' })
  if (e.lang_vi) out.push({ key: 'elig.langVi' })
  if (e.level === 'korean_only') out.push({ key: 'elig.koreanOnly' })
  if (e.eps) out.push({ key: 'elig.eps' })
  else if (e.level === 'foreigner') out.push({ key: 'elig.foreigner' })
  if (e.visas.length) out.push({ key: 'elig.visa', d: e.visas.join(', ') })
  return out
}
