import { beforeEach, describe, expect, it } from 'vitest'
import { LocalStore, StoreError, type StorageLike } from './localStore'

const mem = (): StorageLike => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } }
let s: LocalStore; let clock = 1_000_000
const now = () => clock
const as = (id: string) => s.switchTo(id)
let a = '', b = ''
beforeEach(() => {
  s = new LocalStore(mem(), now)
  a = s.signUp({ nickname: 'Anh', country: 'KR', language: 'vi' }).id
  b = s.signUp({ nickname: 'Bora', country: 'KR', language: 'ko' }).id
  as(a)
})

describe('광장·사람 찾기', () => {
  it('캐릭터는 가입 정보와 따로 저장되고 이름·성별·지역으로 찾는다', () => {
    as(b); s.saveCharacter({ name: 'Bora', age: 25, gender: 'female', city: 'Seoul' })
    as(a)
    expect(s.findPeople({ name: 'bor' }).map((c) => c.memberId)).toEqual([b])
    expect(s.findPeople({ gender: 'male' })).toEqual([])
    expect(s.findPeople({ city: 'seo' })).toHaveLength(1)
  })
  it('접속 중은 2분 안에 활동한 사람', () => {
    as(b); s.saveCharacter({ name: 'Bora', age: 25, gender: 'female', city: 'Seoul' }); as(a)
    expect(s.onlineCharacters()).toHaveLength(1)
    clock += 3 * 60 * 1000
    expect(s.onlineCharacters()).toHaveLength(0)
  })
})

describe('대화', () => {
  it('개인 대화는 같은 두 사람이면 한 방을 다시 쓰고, 메시지·읽지 않음이 맞다', () => {
    const t1 = s.openDirect(b); expect(s.openDirect(b).id).toBe(t1.id)
    s.send(t1.id, 'xin chào')
    as(b); expect(s.unreadCount(t1.id)).toBe(1); s.markRead(t1.id); expect(s.unreadCount(t1.id)).toBe(0)
    expect(s.unreadNotices()).toBe(1)
  })
  it('글을 고치면 고친 글자로 언어를 다시 정한다(번역 대상 판정용)', () => {
    const t = s.openDirect(b); const m = s.send(t.id, '안녕하세요')
    expect(m.lang).toBe('ko'); s.editMessage(m.id, 'Chào anh nhé')
    expect(s.messagesOf(t.id).find((x) => x.id === m.id)!.lang).toBe('vi')
  })
  it('첨부 메시지를 지우면 내용·첨부 경로가 비고, 지운 첨부 경로를 돌려준다(파일 삭제용)', () => {
    const t = s.openDirect(b)
    const m = s.sendRich(t.id, { kind: 'image', meta: { path: `${t.id}/${a}/x.png` } })
    expect(s.deleteMessage(m.id)).toBe(`${t.id}/${a}/x.png`)
    const after = s.messagesOf(t.id).find((x) => x.id === m.id)!
    expect(after.meta).toEqual({}); expect(after.deletedAt).toBeTruthy()
    expect(s.deleteMessage(s.send(t.id, 'hi').id)).toBeUndefined()
  })
  it('그룹 방장만 강퇴, 강퇴된 사람은 스스로 재참여 못 하고 방장 재초대로만 돌아온다', () => {
    const room = s.createRoom('모임'); const c = s.signUp({ nickname: 'Chi', country: 'KR', language: 'vi' }).id
    as(b); s.joinRoom(room.id); as(c); s.joinRoom(room.id)
    as(b); expect(() => s.kickMember(room.id, c)).toThrowError(/forbidden/)
    as(a); expect(() => s.kickMember(room.id, a)).toThrowError(/forbidden/)
    s.kickMember(room.id, c); expect(s.thread(room.id)!.memberIds).toEqual([a, b])
    as(c); expect(() => s.joinRoom(room.id)).toThrowError(/forbidden/)
    s.requestFriend(b); as(b); s.acceptFriend(c); expect(() => s.inviteToRoom(room.id, c)).toThrowError(/forbidden/)
    as(a); expect(() => s.inviteToRoom(room.id, c)).toThrowError(/forbidden/) // 친구 아님
    s.requestFriend(c); as(c); s.acceptFriend(a); as(a); s.inviteToRoom(room.id, c)
    expect(s.thread(room.id)!.memberIds).toContain(c); expect(s.thread(room.id)!.bannedIds).toEqual([])
    expect(() => s.inviteToRoom(room.id, c)).toThrowError(/forbidden/) // 이미 참여
    as(a); s.leaveRoom(room.id); expect(() => s.kickMember(room.id, c)).toThrowError(/forbidden/) // 나간 방장
    expect(s.thread(room.id)!.createdBy).toBe(b); as(b); s.kickMember(room.id, c); expect(s.thread(room.id)!.memberIds).toEqual([b])
  })
  it('채용·거래 대화는 개인 대화와 따로 만들어진다', () => {
    expect(s.openDirect(b, 'job', 'listing:x').id).not.toBe(s.openDirect(b).id)
  })
  it('자유 대화방: 만들고 참여·나가기', () => {
    const r = s.createRoom('수다방'); as(b); s.joinRoom(r.id); s.send(r.id, 'hi')
    expect(s.thread(r.id)!.memberIds).toHaveLength(2); s.leaveRoom(r.id); expect(s.thread(r.id)!.memberIds).toEqual([a])
  })
  it('방 구성원이 아니면 보낼 수 없다', () => {
    const r = s.createRoom('x'); as(b)
    expect(() => s.send(r.id, 'hi')).toThrowError(StoreError)
  })
})

describe('차단·신고·친구', () => {
  it('차단하면 대화 열기·보내기·사람 찾기에서 서로 사라진다', () => {
    as(b); s.saveCharacter({ name: 'Bora', age: 25, gender: 'female', city: 'Seoul' }); as(a)
    const t = s.openDirect(b); s.block(b)
    expect(() => s.send(t.id, 'x')).toThrowError(/blocked/)
    expect(() => s.openDirect(b)).toThrowError(/blocked/)
    expect(s.findPeople({})).toEqual([]); as(b); expect(s.myThreads()).toEqual([])
  })
  it('신고는 이유가 있어야 기록된다', () => {
    expect(() => s.report('member', b, ' ')).toThrowError(/empty/)
    s.report('member', b, '사기'); expect(s.snapshot().reports).toHaveLength(1)
  })
  it('친구 요청→수락', () => {
    s.requestFriend(b); expect(s.friendsOf()[0].status).toBe('pending-out')
    as(b); expect(s.friendsOf()[0].status).toBe('pending-in'); s.acceptFriend(a); expect(s.friendsOf()[0].status).toBe('accepted')
  })
})

describe('등록·관심·검색', () => {
  it('등록물은 종류별로 보이고 숨기면 사라지며 검색된다', () => {
    const l = s.createListing({ kind: 'room', title: '원룸', desc: '역 근처', price: '30만', city: 'Ansan' })
    s.createListing({ kind: 'job', title: '공장 구인', desc: '', price: '', city: 'Ansan' })
    expect(s.listings('room')).toHaveLength(1); expect(s.search('역').listings).toHaveLength(1)
    s.toggleFavorite(`listing:${l.id}`); expect(s.isFavorite(`listing:${l.id}`)).toBe(true)
    s.hideListing(l.id); expect(s.listings('room')).toHaveLength(0)
  })
  it('가입하지 않으면 쓰기가 막힌다', () => { s.signOut(); expect(() => s.createRoom('x')).toThrowError(/not_signed_in/) })
  it('저장 후 다시 읽어도 유지된다', () => {
    const st = mem(); const x = new LocalStore(st, now); x.signUp({ nickname: 'Z', country: 'VN', language: 'vi' })
    expect(new LocalStore(st, now).me()?.nickname).toBe('Z')
  })
})

describe('관리자 권한', () => {
  it('관리자가 아니면 모든 관리 기능이 forbidden', () => {
    expect(() => s.adminListings({ limit: 50, offset: 0 })).toThrow(/forbidden/); expect(() => s.adminBulkListings(['x'], 'hide')).toThrow(/forbidden/); expect(() => s.adminMembers()).toThrow(/forbidden/)
    expect(() => s.adminSetHidden('x', true)).toThrow(/forbidden/); expect(() => s.adminReports()).toThrow(/forbidden/)
  })
  it('관리자는 남의 글을 숨기고 되살리며 신고를 처리한다', () => {
    const l = s.createListing({ kind: 'job', title: 'T', desc: '', price: '', city: '' })
    s.report('listing', l.id, '스팸')
    as(b); (s.me() as { role: string }).role = 'admin'
    expect(s.adminMembers()).toHaveLength(2)
    s.adminSetHidden(l.id, true); expect(s.adminListings({ limit: 50, offset: 0 }).rows[0].hidden).toBe(true)
    const r = s.adminReports()[0]; expect(r.status).toBe('open'); s.adminResolveReport(r.id); expect(s.adminReports()[0].status).toBe('resolved')
    s.adminSetHidden(l.id, false); expect(s.adminListings({ limit: 50, offset: 0 }).rows[0].hidden).toBe(false)
  })
})

describe('권한 변경·정지', () => {
  const makeAdmin = () => { as(b); (s.me() as { role: string }).role = 'admin' }
  it('관리자만, 자기 자신·관리자 대상은 거절', () => {
    expect(() => s.adminSetRole(b, 'admin')).toThrow(/forbidden/)
    makeAdmin(); expect(() => s.adminSetRole(b, 'user')).toThrow(/self/)
    s.adminSetRole(a, 'admin'); expect(s.member(a)?.role).toBe('admin')
    expect(() => s.adminSuspend(a, clock + 1000)).toThrow(/forbidden/)
    s.adminSetRole(a, 'user'); expect(s.member(a)?.role).toBe('user')
  })
  it('정지 중에는 글·메시지·친구 요청 불가, 기간이 지나거나 해제하면 가능', () => {
    const t = s.openDirect(b, 'dm', null)
    makeAdmin(); s.adminSuspend(a, clock + 60_000)
    as(a)
    expect(() => s.createListing({ kind: 'job', title: 'x', desc: '', price: '', city: '' })).toThrow(/suspended/)
    expect(() => s.send(t.id, 'hi')).toThrow(/suspended/)
    expect(() => s.requestFriend(b)).toThrow(/suspended/)
    clock += 120_000; expect(() => s.createListing({ kind: 'job', title: 'x', desc: '', price: '', city: '' })).not.toThrow()
    as(b); s.adminSuspend(a, clock + 60_000); s.adminSuspend(a, null); as(a)
    expect(() => s.send(t.id, 'hi')).not.toThrow()
  })
  it('과거 시각으로는 정지할 수 없다', () => { makeAdmin(); expect(() => s.adminSuspend(a, clock - 1)).toThrow() })
  it('직원: 공고 보기·수정·휴지통·되살리기는 되고 권한·정지는 안 됨', () => {
    as(a); const l = s.createListing({ kind: 'job', title: '원래', desc: '', price: '', city: '' })
    makeAdmin(); s.adminSetRole(a, 'staff'); as(a)
    expect(() => s.adminSetRole(b, 'staff')).toThrow(/forbidden/); expect(() => s.adminSuspend(b, clock + 1000)).toThrow(/forbidden/)
    s.adminEditListing(l.id, { title: ' 고친 제목 ' }); expect(s.listing(l.id)?.title).toBe('고친 제목')
    s.adminTrashListing(l.id, '중복'); const x = s.listing(l.id)!; expect(x.hidden).toBe(true); expect((x.attrs.trashed as { reason: string }).reason).toBe('중복')
    expect(s.adminListings({ ...{ limit: 50, offset: 0 }, status: 'trash' }).rows.map((y) => y.id)).toEqual([l.id])
    s.adminRestoreListing(l.id); expect(s.listing(l.id)?.hidden).toBe(false); expect(s.listing(l.id)?.attrs.trashed).toBeUndefined()
    expect(() => s.adminRestoreListing(l.id)).toThrow()
  })
  it('일괄 처리·동시 수정·작업 이력(서버 함수와 같은 규칙)', () => {
    makeAdmin(); const ids = [1, 2, 3].map((i) => s.createListing({ kind: 'job', title: `글${i}`, desc: '', price: '', city: '' }).id) // 남(b)의 글
    s.adminSetRole(a, 'staff'); as(a)
    expect(() => s.adminActionLog(10, 0)).toThrow(/forbidden/) // 이력은 관리자만
    expect(s.adminBulkListings(ids, 'hide')).toBe(3); expect(s.adminBulkListings(ids, 'hide')).toBe(0) // 이미 숨긴 글은 건너뜀
    expect(s.adminBulkListings(ids.slice(0, 2), 'trash', '중복')).toBe(2); expect(s.adminBulkListings(ids, 'publish')).toBe(1) // 휴지통 글은 공개 안 됨
    expect(s.adminListingStats()).toMatchObject({ public: 1, hidden: 0, trash: 2 })
    expect(() => s.adminBulkListings([], 'hide')).toThrow(); expect(() => s.adminBulkListings(Array(201).fill('x'), 'hide')).toThrow()
    const v = s.listing(ids[2])!.version!; s.adminEditListing(ids[2], { title: '먼저' }, v)
    expect(() => s.adminEditListing(ids[2], { title: '늦게' }, v)).toThrow(/conflict/); expect(s.listing(ids[2])?.title).toBe('먼저') // 덮어쓰지 않음
    as(b); const log = s.adminActionLog(50, 0)
    expect(log.total).toBe(7); expect(log.rows[0]).toMatchObject({ action: 'listing_edit', actorId: a, listingId: ids[2], before: { title: '글3' }, after: { title: '먼저' } })
    expect(log.rows.filter((x) => x.action === 'listing_trash').map((x) => (x.after['attrs.trashed'] as { reason: string }).reason)).toEqual(['중복', '중복'])
  })
})

describe('여러 탭이 같은 저장분을 쓸 때', () => {
  it('낡은 탭이 저장해도 다른 탭의 변경이 사라지지 않는다(sync 뒤 저장)', () => {
    const mem = new Map<string, string>(); const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
    const a = new LocalStore(st as never, () => 1); const b = new LocalStore(st as never, () => 1)
    a.signUp({ nickname: 'A', country: 'KR', language: 'ko' }); a.saveCharacter({ name: '오너', age: 30, gender: 'male', city: '서울' })
    b.sync(); b.signUp({ nickname: 'B', country: 'KR', language: 'ko' }); b.heartbeat() // 낡은 상태였다면 A의 캐릭터를 지웠을 저장
    a.sync(); expect(a.findPeople({ name: '오너' }).length).toBe(1)
  })
})

describe('환율(급여 동 환산)', () => {
  it('읽기만 한다 — 화면·관리자가 넣는 경로 없음(서버가 하루 한 번 갱신)', () => {
    expect(s.exchangeRates()).toEqual([])
    expect((s as unknown as Record<string, unknown>).adminSetRate).toBeUndefined()
  })
})
