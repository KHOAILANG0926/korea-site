import { describe, expect, it } from 'vitest'
import type { Listing } from './types'
import { listingStats, queryListings, reasonsOf, statusOf } from './adminQuery'

const L = (id: string, o: Partial<Listing> = {}): Listing => ({ id, kind: 'job', ownerId: 'o', title: id, desc: '', price: '', city: '', country: 'KR', attrs: {}, address: '', hidden: false, createdAt: Date.parse('2026-12-15T03:00:00Z'), ...o })
const ls = [
  L('pub', { attrs: { source: 'work24', collected_at: '2026-12-14T12:00:00Z', company: '성원' } }),
  L('h1', { hidden: true, attrs: { source: 'work24', collected_at: '2026-12-14T12:00:00Z', review: ['location_upstream_failed'] } }),
  L('h2', { hidden: true, createdAt: Date.parse('2026-12-14T03:00:00Z') }),
  L('tr', { hidden: true, attrs: { trashed: { by: 's', reason: '중복' }, review: ['no_price'] } }),
]
const all = { limit: 50, offset: 0 }
describe('관리자 공고 조회 규칙(DB 함수와 같은 조건)', () => {
  it('상태: 휴지통이 숨김보다 먼저', () => { expect(ls.map(statusOf)).toEqual(['public', 'hidden', 'hidden', 'trash']) })
  it('숨김 이유: 수집 이유, 없으면 직접 숨김, 휴지통·공개는 없음', () => { expect(ls.map(reasonsOf)).toEqual([[], ['location_upstream_failed'], ['manual'], []]) })
  it('대시보드 숫자·이유·수집 묶음(전체 기준)', () => {
    const d = listingStats(ls, 2, Date.parse('2026-12-15T10:00:00Z'))
    expect([d.public, d.hidden, d.trash, d.today, d.openReports]).toEqual([1, 2, 1, 3, 2])
    expect(d.reasons).toEqual([['location_upstream_failed', 1], ['manual', 1]])
    expect(d.runs).toEqual([{ source: 'work24', day: '2026-12-14', n: 2, hidden: 1 }])
  })
  it('거르기: 상태·이유·수집원·검색(회사 포함), 전체 건수와 쪽 나누기', () => {
    expect(queryListings(ls, { ...all, status: 'hidden' }).rows.map((x) => x.id)).toEqual(['h1', 'h2'])
    expect(queryListings(ls, { ...all, reason: 'location_upstream_failed' }).rows.map((x) => x.id)).toEqual(['h1'])
    expect(queryListings(ls, { ...all, source: 'work24' }).total).toBe(2)
    expect(queryListings(ls, { ...all, q: '성원' }).rows.map((x) => x.id)).toEqual(['pub'])
    const p = queryListings(ls, { limit: 2, offset: 2 }); expect(p.total).toBe(4); expect(p.rows.map((x) => x.id)).toEqual(['tr', 'h2'])
  })
})
