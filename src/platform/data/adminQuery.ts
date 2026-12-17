// 관리자 공고 조회 규칙(시험 모드 저장소와 화면이 함께 씀). 서버 연결 모드에서는 같은 규칙을 DB 함수 admin_listings·admin_listing_stats 가 전체 DB 기준으로 한다.
import type { Listing } from './types'

export type AdminStatus = 'public' | 'hidden' | 'trash'
export const statusOf = (l: Pick<Listing, 'hidden' | 'attrs'>): AdminStatus => (l.attrs?.trashed ? 'trash' : l.hidden ? 'hidden' : 'public')
/** 숨김 이유: 수집이 남긴 attrs.review, 없으면 직접 숨김(manual). 공개·휴지통이면 없음. */
export const reasonsOf = (l: Pick<Listing, 'hidden' | 'attrs'>): string[] => {
  if (statusOf(l) !== 'hidden') return []
  const r = Array.isArray(l.attrs?.review) ? (l.attrs.review as unknown[]).filter((x): x is string => typeof x === 'string') : []
  return r.length ? r : ['manual']
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** 검수 목록 거르기·쪽 나누기(서버는 같은 조건으로 전체 DB에서 거른다) */
export interface AdminListingQuery { status?: AdminStatus | ''; reason?: string; source?: string; q?: string; limit: number; offset: number }
export interface AdminListingPage { rows: Listing[]; total: number }
export function queryListings(ls: Listing[], f: AdminListingQuery): AdminListingPage {
  const q = (f.q ?? '').trim().toLowerCase()
  const hit = ls.filter((l) => (!f.status || statusOf(l) === f.status) && (!f.reason || reasonsOf(l).includes(f.reason)) && (!f.source || str(l.attrs?.source) === f.source)
    && (!q || [l.title, l.address, l.city, str(l.attrs?.company)].some((x) => x.toLowerCase().includes(q))))
    .sort((a, b) => b.createdAt - a.createdAt)
  return { total: hit.length, rows: hit.slice(f.offset, f.offset + f.limit) }
}

/** 대시보드 숫자(전체 기준) */
export interface AdminRun { source: string; day: string; n: number; hidden: number }
export interface AdminStats { public: number; hidden: number; trash: number; today: number; openReports: number; reasons: [string, number][]; runs: AdminRun[] }
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export function listingStats(ls: Listing[], openReports: number, now = Date.now()): AdminStats {
  const s: AdminStats = { public: 0, hidden: 0, trash: 0, today: 0, openReports, reasons: [], runs: [] }; const reasons: Record<string, number> = {}; const runs: Record<string, AdminRun> = {}
  for (const l of ls) {
    s[statusOf(l)]++; if (dayOf(l.createdAt) === dayOf(now)) s.today++
    for (const r of reasonsOf(l)) reasons[r] = (reasons[r] ?? 0) + 1
    const src = str(l.attrs?.source); const day = str(l.attrs?.collected_at).slice(0, 10)
    if (src && day) { const g = (runs[`${src}|${day}`] ??= { source: src, day, n: 0, hidden: 0 }); g.n++; if (l.hidden) g.hidden++ }
  }
  s.reasons = Object.entries(reasons).sort((a, b) => b[1] - a[1])
  s.runs = Object.values(runs).sort((a, b) => b.day.localeCompare(a.day) || a.source.localeCompare(b.source)).slice(0, 7)
  return s
}

/** 일괄 처리(한 번에 200건까지). 대상 상태가 아닌 공고는 건너뛴다(남이 먼저 바꾼 상태를 덮지 않음). */
export type BulkAction = 'publish' | 'hide' | 'trash' | 'restore'
export const BULK_MAX = 200

/** 작업 이력 한 줄(관리자만 봄): 작업자·시간·대상·바뀐 칸의 전후 값 */
export interface ActionLogRow { id: string; at: number; action: string; actorId: string; actor: string; listingId: string | null; listingTitle: string | null; target: string | null; before: Record<string, unknown>; after: Record<string, unknown>; detail: Record<string, unknown> }
