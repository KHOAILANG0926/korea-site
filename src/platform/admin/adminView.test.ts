import { describe, expect, it } from 'vitest'
import type { Listing } from '../data/types'
import { dashboard, filterListings, reasonsOf, statusOf } from './adminView'

const L = (id: string, o: Partial<Listing> = {}): Listing => ({ id, kind: 'job', ownerId: 'o', title: id, desc: '', price: '', city: '', country: 'KR', attrs: {}, address: '', hidden: false, createdAt: Date.parse('2026-12-15T03:00:00Z'), ...o })
const ls = [
  L('pub', { attrs: { source: 'work24', collected_at: '2026-12-14T12:00:00Z', company: '성원' } }),
  L('h1', { hidden: true, attrs: { source: 'work24', collected_at: '2026-12-14T12:00:00Z', review: ['location_upstream_failed'] } }),
  L('h2', { hidden: true }),
  L('tr', { hidden: true, attrs: { trashed: { by: 's', reason: '중복' }, review: ['no_price'] } }),
]
describe('관리자 화면 계산', () => {
  it('상태: 휴지통이 숨김보다 먼저', () => { expect(ls.map(statusOf)).toEqual(['public', 'hidden', 'hidden', 'trash']) })
  it('숨김 이유: 수집 이유, 없으면 직접 숨김, 휴지통·공개는 없음', () => { expect(ls.map(reasonsOf)).toEqual([[], ['location_upstream_failed'], ['manual'], []]) })
  it('대시보드 숫자·이유·수집 묶음', () => {
    const d = dashboard(ls, Date.parse('2026-12-15T10:00:00Z'))
    expect(d.count).toEqual({ public: 1, hidden: 2, trash: 1, today: 4 })
    expect(d.reasons).toEqual([['location_upstream_failed', 1], ['manual', 1]])
    expect(d.runs).toEqual([{ source: 'work24', day: '2026-12-14', n: 2, hidden: 1 }])
  })
  it('거르기: 상태·이유·검색(회사 포함)', () => {
    expect(filterListings(ls, { status: 'hidden', reason: '', q: '' }).map((x) => x.id)).toEqual(['h1', 'h2'])
    expect(filterListings(ls, { status: '', reason: 'location_upstream_failed', q: '' }).map((x) => x.id)).toEqual(['h1'])
    expect(filterListings(ls, { status: '', reason: '', q: '성원' }).map((x) => x.id)).toEqual(['pub'])
  })
})
