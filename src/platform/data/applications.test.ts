// 시험 모드 저장소의 지원·만료 규칙(DB 함수 apply_listing·set_application_status·만료 정책과 같은 규칙인지).
import { beforeEach, describe, expect, it } from 'vitest'
import { LocalStore, type StorageLike } from './localStore'

const mem = (): StorageLike => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } }
const DAY = 86400000
let s: LocalStore; let clock = 1_000_000_000
let own = '', a = '', b = '', job = ''
const code = (fn: () => unknown) => { try { fn(); return 'ok' } catch (e) { return (e as { code?: string }).code } }
beforeEach(() => {
  s = new LocalStore(mem(), () => clock)
  own = s.signUp({ nickname: 'Owner', country: 'KR', language: 'ko' }).id
  a = s.signUp({ nickname: 'Anh', country: 'KR', language: 'vi' }).id
  b = s.signUp({ nickname: 'Bao', country: 'KR', language: 'vi' }).id
  s.switchTo(own); job = s.createListing({ kind: 'job', title: 'Kho hàng', desc: '', price: '', city: '' }).id
})

describe('만료·갱신', () => {
  it('기본 30일, 최대 90일, 만료되면 남의 목록에서 빠지고 작성자 목록에는 남음, 갱신하면 다시 보임', () => {
    expect(s.listing(job)!.expiresAt).toBe(clock + 30 * DAY)
    expect(code(() => s.createListing({ kind: 'job', title: 'x', desc: '', price: '', city: '', expiresAt: clock + 91 * DAY }))).toBe('expiry_too_far')
    clock += 31 * DAY
    expect(s.listings().map((l) => l.id)).toContain(job)
    s.switchTo(a); expect(s.listings().map((l) => l.id)).not.toContain(job)
    expect(code(() => s.renewListing(job))).toBe('not_found')
    s.switchTo(own); s.renewListing(job, 30)
    s.switchTo(a); expect(s.listings().map((l) => l.id)).toContain(job)
  })
})

describe('간편 지원·지원 현황·채용 관리', () => {
  it('지원 → 작성자에게 알림, 중복 불가, 내 글·만료·수집 글은 불가', () => {
    expect(code(() => s.apply(job))).toBe('own_listing')
    s.switchTo(a); const id = s.apply(job, 'Visa D-10')
    expect(code(() => s.apply(job))).toBe('already_applied')
    expect(s.myApplications().map((x) => x.id)).toEqual([id])
    s.switchTo(own); expect(s.receivedApplications()).toHaveLength(1); expect(s.notices()[0].link).toBe('/jobs/hiring')
    const ext = s.createListing({ kind: 'job', title: '수집', desc: '', price: '', city: '', attrs: { source: 'worknet' } }).id
    s.switchTo(b); expect(code(() => s.apply(ext))).toBe('external_listing')
    clock += 31 * DAY; expect(code(() => s.apply(job))).toBe('not_found')
  })
  it('상태: 작성자 확인·결정(알림), 지원자 취소(결정 전만), 취소 뒤 다시 지원', () => {
    s.switchTo(a); const id = s.apply(job)
    expect(code(() => s.setApplicationStatus(id, 'accepted'))).toBe('forbidden')
    s.switchTo(own); s.setApplicationStatus(id, 'viewed'); s.setApplicationStatus(id, 'accepted'); s.setApplicationStatus(id, 'viewed')
    expect(s.receivedApplications()[0].status).toBe('accepted')
    s.switchTo(a); expect(s.notices()[0].link).toBe('/jobs/applied'); expect(code(() => s.setApplicationStatus(id, 'withdrawn'))).toBe('decided')
    s.switchTo(b); const id2 = s.apply(job); s.setApplicationStatus(id2, 'withdrawn')
    s.switchTo(own); expect(code(() => s.setApplicationStatus(id2, 'rejected'))).toBe('withdrawn')
    s.switchTo(b); expect(s.apply(job, 'again')).toBe(id2); expect(s.myApplications()[0].status).toBe('submitted')
  })
})
