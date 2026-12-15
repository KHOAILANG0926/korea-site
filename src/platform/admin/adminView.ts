// 관리자 화면 계산(화면 없이 시험): 공고 상태·숨김 이유·대시보드 숫자·거르기.
import type { Listing } from '../data/types'

export type AdminStatus = 'public' | 'hidden' | 'trash'
export const statusOf = (l: Pick<Listing, 'hidden' | 'attrs'>): AdminStatus => (l.attrs?.trashed ? 'trash' : l.hidden ? 'hidden' : 'public')
/** 숨김 이유: 수집이 남긴 attrs.review, 없으면 직접 숨김(manual). 공개·휴지통이면 없음. */
export const reasonsOf = (l: Pick<Listing, 'hidden' | 'attrs'>): string[] => {
  if (statusOf(l) !== 'hidden') return []
  const r = Array.isArray(l.attrs?.review) ? (l.attrs.review as unknown[]).filter((x): x is string => typeof x === 'string') : []
  return r.length ? r : ['manual']
}
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function dashboard(ls: Listing[], now = Date.now()) {
  const count = { public: 0, hidden: 0, trash: 0, today: 0 }; const reasons: Record<string, number> = {}; const runs: Record<string, { source: string; day: string; n: number; hidden: number }> = {}
  for (const l of ls) {
    count[statusOf(l)]++; if (dayOf(l.createdAt) === dayOf(now)) count.today++
    for (const r of reasonsOf(l)) reasons[r] = (reasons[r] ?? 0) + 1
    const src = typeof l.attrs?.source === 'string' ? l.attrs.source : ''; const at = typeof l.attrs?.collected_at === 'string' ? Date.parse(l.attrs.collected_at) : NaN
    if (src && Number.isFinite(at)) { const k = `${src}|${dayOf(at)}`; const g = (runs[k] ??= { source: src, day: dayOf(at), n: 0, hidden: 0 }); g.n++; if (statusOf(l) !== 'public') g.hidden++ }
  }
  return { count, reasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]), runs: Object.values(runs).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 5) }
}

export interface AdminFilter { status: AdminStatus | ''; reason: string; q: string }
export function filterListings(ls: Listing[], f: AdminFilter): Listing[] {
  const q = f.q.trim().toLowerCase()
  return ls.filter((l) => (!f.status || statusOf(l) === f.status) && (!f.reason || reasonsOf(l).includes(f.reason))
    && (!q || [l.title, l.address, l.city, typeof l.attrs?.company === 'string' ? l.attrs.company : ''].some((x) => x.toLowerCase().includes(q))))
}
