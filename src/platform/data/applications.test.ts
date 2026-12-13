// 시험 모드 저장소의 지원·모집 기간 규칙(DB 함수 apply_listing·set_application_status·읽기 정책과 같은 규칙인지).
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

describe('모집 기간(업체·원문이 정한 그대로, 기본 기간·상한 없음)', () => {
  it('아무것도 안 정하면 마감일 미기재(상시로 바꾸지 않음), 상시 채용은 따로, 날짜는 상한 없이, 마감하면 남에게 안 보임', () => {
    expect(s.listing(job)!.expiresAt).toBeNull(); expect(s.listing(job)!.alwaysOpen).toBe(false)
    const always = s.createListing({ kind: 'job', title: '상시', desc: '', price: '', city: '', alwaysOpen: true })
    expect(always.alwaysOpen).toBe(true); expect(always.expiresAt).toBeNull()
    const far = s.createListing({ kind: 'job', title: 'x', desc: '', price: '', city: '', expiresAt: clock + 500 * DAY, alwaysOpen: true })
    expect(far.expiresAt).toBe(clock + 500 * DAY); expect(far.alwaysOpen).toBe(false) // 마감일과 상시는 함께 두지 않음
    clock += 400 * DAY; s.switchTo(a); expect(s.listings().map((l) => l.id)).toContain(job)
    s.switchTo(own); s.setRecruitPeriod(job, { expiresAt: clock, alwaysOpen: false }); clock += 1
    expect(s.listings().map((l) => l.id)).toContain(job)
    s.switchTo(a); expect(s.listings().map((l) => l.id)).not.toContain(job)
    expect(code(() => s.setRecruitPeriod(job, { expiresAt: null, alwaysOpen: true }))).toBe('not_found')
    s.switchTo(own); s.setRecruitPeriod(job, { expiresAt: null, alwaysOpen: true }); expect(s.listing(job)!.alwaysOpen).toBe(true)
    s.setRecruitPeriod(job, { expiresAt: null, alwaysOpen: false }); expect(s.listing(job)!.alwaysOpen).toBe(false)
    s.switchTo(a); expect(s.listings().map((l) => l.id)).toContain(job)
  })
})

describe('간편 지원·지원 현황·채용 관리', () => {
  it('지원 → 작성자에게 알림, 중복 불가, 내 글·마감·수집 글은 불가', () => {
    expect(code(() => s.apply(job))).toBe('own_listing')
    s.switchTo(a); const id = s.apply(job, 'Visa D-10')
    expect(code(() => s.apply(job))).toBe('already_applied')
    expect(s.myApplications().map((x) => x.id)).toEqual([id])
    s.switchTo(own); expect(s.receivedApplications()).toHaveLength(1); expect(s.notices()[0].link).toBe('/jobs/hiring')
    const ext = s.createListing({ kind: 'job', title: '수집', desc: '', price: '', city: '', attrs: { source: 'worknet' } }).id
    s.switchTo(b); expect(code(() => s.apply(ext))).toBe('external_listing')
    s.switchTo(own); s.setRecruitPeriod(job, { expiresAt: clock, alwaysOpen: false }); clock += 1; s.switchTo(b); expect(code(() => s.apply(job))).toBe('not_found')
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
