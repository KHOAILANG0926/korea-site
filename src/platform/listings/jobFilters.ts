// PC 일자리 목록의 왼쪽 고르는 칸(대표 2026-12-25 시안). 원문에 적힌 값으로만 거르고, 적히지 않은 공고는 어느 칸에도 넣지 않는다.
// 같은 묶음 안에서는 하나라도 맞으면, 묶음끼리는 모두 맞아야 남는다.
import type { Listing } from '../data/types'
import { eligibilityOf, type Viewer } from './eligibility'
import { factsOf } from './factsView'
import { isPartTime, jobCategory, jobFacts } from './jobInfo'

export type JobPicks = Record<'fit' | 'work' | 'cat' | 'korean', string[]>
export const NO_PICKS: JobPicks = { fit: [], work: [], cat: [], korean: [] }
export const FIT = ['vietnamese', 'foreigner', 'visa'] as const
export const WORK = ['full', 'part'] as const
export const KOREAN = ['none', 'basic', 'mid', 'high'] as const

export function hasPick(l: Listing, group: keyof JobPicks, id: string, v: Viewer): boolean {
  if (group === 'cat') return jobCategory(l).id === id
  if (group === 'korean') return factsOf(l)?.korean === id
  if (group === 'work') return id === 'part' ? isPartTime(l) : !isPartTime(l) && (l.attrs?.employ === 'full' || /정규|상용|기간의 정함이 없는/.test(jobFacts(l.desc ?? '')['고용형태'] ?? ''))
  const e = eligibilityOf(l); if (!e) return false
  if (id === 'vietnamese') return e.level === 'vietnamese'
  if (id === 'foreigner') return e.level === 'foreigner' || !!e.eps || e.visas.length > 0
  return v.visas.some((x) => e.visas.includes(x) || (!!e.eps && (x === 'E-9' || x === 'H-2')))
}
export const pickJobs = <T extends Listing>(items: T[], p: JobPicks, v: Viewer): T[] =>
  items.filter((l) => (Object.keys(p) as (keyof JobPicks)[]).every((g) => !p[g].length || p[g].some((id) => hasPick(l, g, id, v))))
export const togglePick = (p: JobPicks, g: keyof JobPicks, id: string): JobPicks => ({ ...p, [g]: p[g].includes(id) ? p[g].filter((x) => x !== id) : [...p[g], id] })
