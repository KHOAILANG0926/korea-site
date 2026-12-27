// DB가 연결되기 전의 저장소(브라우저 localStorage). 실제 DB 어댑터가 같은 메서드를 구현해 갈아끼운다.
// 화면은 이 파일을 직접 쓰지 않고 core/index.ts의 store만 쓴다.
import { emptyState, isExpired, type Application, type ApplicationStatus, type Character, type ExchangeRate, type Favorite, type Gender, type Listing, type ListingKind, type Member, type Role, type LocalAnswer, type LocalQuestion, type Message, type MessageKind, type QnaTopic, type Question, type QuestionRow, type ReportKind, type State, type Thread, type ThreadKind, ONLINE_MS, PLAZA_ROOM } from './types'
import { detectLang } from './detectLang'

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }
const KEY = 'gh_local_state_v1'
const SESSION_KEY = 'gh_current_member'

export { RepoError as StoreError } from './errors'
import { RepoError as StoreError } from './errors'
import type { ListingPatch, QuestionQuery } from './repo'
import { BULK_MAX, listingStats, queryListings, statusOf, type ActionLogRow, type AdminListingPage, type AdminListingQuery, type AdminStats, type BulkAction } from './adminQuery'
import { matchesQuery } from './searchText'

let seq = 0
const newId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

export class LocalStore {
  private state: State
  private listeners = new Set<() => void>()
  // session: 탭마다 따로 기억하는 '지금 로그인한 회원'(sessionStorage). 없으면 저장 상태의 값을 쓴다(시험용).
  constructor(private storage: StorageLike, private now: () => number = Date.now, private session: StorageLike | null = null) {
    this.state = this.load()
    if (session) { const id = session.getItem(SESSION_KEY); if (id) this.state.currentMemberId = id }
  }
  private setCurrent(id: string | null) { this.state.currentMemberId = id; this.session?.setItem(SESSION_KEY, id ?? '') }
  private lastRaw: string | null = null
  private load(): State {
    try { const raw = this.storage.getItem(KEY); this.lastRaw = raw; if (raw) return { ...emptyState(), ...JSON.parse(raw) } } catch { /* 깨진 저장분은 무시 */ }
    return emptyState()
  }
  /** 다른 탭에서 바뀐 내용을 다시 읽는다. */
  reload() { const cur = this.state.currentMemberId; this.state = this.load(); if (this.session) this.state.currentMemberId = cur; this.emit() }
  /** 다른 탭이 저장분을 바꿨으면 먼저 다시 읽는다(탭마다 낡은 상태로 통째로 덮어써 남의 변경이 사라지는 것을 막음). 모든 저장소 호출 앞에서 부른다. */
  sync() { if (this.storage.getItem(KEY) !== this.lastRaw) this.reload() }
  private save() { const raw = JSON.stringify(this.state); this.storage.setItem(KEY, raw); this.lastRaw = raw; this.emit() }
  private emit() { this.listeners.forEach((l) => l()) }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  snapshot = (): State => this.state

  // ── 회원 ──
  me(): Member | null { return this.state.members.find((m) => m.id === this.state.currentMemberId) ?? null }
  private requireMe(): Member { const m = this.me(); if (!m) throw new StoreError('not_signed_in'); return m }
  signUp(input: { nickname: string; country: string; language: string }): Member {
    const nickname = input.nickname.trim()
    if (!nickname) throw new StoreError('empty')
    const m: Member = { id: newId('m'), nickname, country: input.country, language: input.language, bio: '', seeker: null, business: null, role: 'user', createdAt: this.now(), lastSeen: this.now() }
    this.state.members.push(m); this.setCurrent(m.id); this.save(); return m
  }
  switchTo(id: string) { if (this.state.members.some((m) => m.id === id)) { this.setCurrent(id); this.save() } }
  signOut() { this.setCurrent(null); this.save() }
  updateProfile(patch: Partial<Pick<Member, 'nickname' | 'country' | 'language' | 'nationality' | 'phone' | 'avatarUrl' | 'bio' | 'seeker' | 'business'>>) {
    const m = this.requireMe(); Object.assign(m, patch); this.save()
  }
  heartbeat() { const m = this.me(); if (m) { m.lastSeen = this.now(); this.save() } }
  member(id: string) { return this.state.members.find((m) => m.id === id) ?? null }

  // ── 광장: 캐릭터·사람 찾기 ──
  saveCharacter(c: { name: string; age: number; gender: Gender; city: string }): Character {
    const m = this.requireMe()
    if (!c.name.trim()) throw new StoreError('empty')
    const next: Character = { memberId: m.id, name: c.name.trim(), age: c.age, gender: c.gender, city: c.city.trim(), updatedAt: this.now() }
    const i = this.state.characters.findIndex((x) => x.memberId === m.id)
    if (i >= 0) this.state.characters[i] = next; else this.state.characters.push(next)
    this.save(); return next
  }
  characterOf(memberId: string) { return this.state.characters.find((c) => c.memberId === memberId) ?? null }
  isOnline(memberId: string) { const m = this.member(memberId); return !!m && this.now() - m.lastSeen < ONLINE_MS }
  /** 사람 찾기: 이름·성별·지역. 나와 차단 관계인 사람은 제외. */
  findPeople(q: { name?: string; gender?: Gender | ''; city?: string }): Character[] {
    const me = this.state.currentMemberId
    const name = q.name?.trim().toLowerCase(); const city = q.city?.trim().toLowerCase()
    return this.state.characters.filter((c) => {
      if (c.memberId === me) return false
      if (this.isBlockedEither(me, c.memberId)) return false
      if (name && !c.name.toLowerCase().includes(name)) return false
      if (q.gender && c.gender !== q.gender) return false
      if (city && !c.city.toLowerCase().includes(city)) return false
      return true
    })
  }
  onlineCharacters(): Character[] { return this.state.characters.filter((c) => c.memberId !== this.state.currentMemberId && this.isOnline(c.memberId) && !this.isBlockedEither(this.state.currentMemberId, c.memberId)) }

  // ── 대화 ──
  private threadFor(kind: ThreadKind, ids: string[], ref: string | null): Thread | undefined {
    const key = [...ids].sort().join(',')
    return this.state.threads.find((t) => t.kind === kind && t.ref === ref && [...t.memberIds].sort().join(',') === key)
  }
  /** 두 사람 사이 대화(개인·채용·거래 공통). 이미 있으면 그대로 돌려준다. */
  openDirect(otherId: string, kind: 'dm' | 'job' | 'trade' = 'dm', ref: string | null = null): Thread {
    const me = this.requireMe()
    if (otherId === me.id) throw new StoreError('self')
    if (!this.member(otherId)) throw new StoreError('not_found')
    if (this.isBlockedEither(me.id, otherId)) throw new StoreError('blocked')
    const found = this.threadFor(kind, [me.id, otherId], ref); if (found) return found
    const t: Thread = { id: newId('t'), kind, title: '', memberIds: [me.id, otherId], ref, createdAt: this.now() }
    this.state.threads.push(t); this.save(); return t
  }
  createRoom(title: string): Thread {
    const me = this.requireMe(); if (!title.trim()) throw new StoreError('empty')
    const t: Thread = { id: newId('t'), kind: 'group', title: title.trim(), memberIds: [me.id], ref: null, createdAt: this.now(), createdBy: me.id }
    this.state.threads.push(t); this.save(); return t
  }
  joinRoom(threadId: string) {
    const me = this.requireMe()
    if (threadId === PLAZA_ROOM && !this.thread(PLAZA_ROOM)) this.state.threads.push({ id: PLAZA_ROOM, kind: 'group', title: '광장', memberIds: [], ref: 'plaza', createdAt: this.now(), createdBy: null })
    const t = this.thread(threadId)
    if (!t || t.kind !== 'group') throw new StoreError('not_found')
    if (t.bannedIds?.includes(me.id)) throw new StoreError('forbidden')
    if (!t.memberIds.includes(me.id)) { t.memberIds.push(me.id); this.save() }
  }
  kickMember(threadId: string, who: string) {
    const me = this.requireMe(); const t = this.thread(threadId)
    if (!t || t.kind !== 'group' || t.createdBy !== me.id || !t.memberIds.includes(me.id) || who === me.id) throw new StoreError('forbidden')
    this.requireActive(me)
    if (!t.memberIds.includes(who)) throw new StoreError('not_member')
    t.memberIds = t.memberIds.filter((x) => x !== who); t.bannedIds = [...(t.bannedIds ?? []).filter((x) => x !== who), who]
    this.state.notices.push({ id: newId('n'), memberId: who, text: `"${t.title}"`.slice(0, 80), link: null, read: false, createdAt: this.now() })
    this.save()
  }
  inviteToRoom(threadId: string, who: string) {
    const me = this.requireMe(); const t = this.thread(threadId)
    if (!t || t.kind !== 'group' || !t.memberIds.includes(me.id)) throw new StoreError('forbidden')
    this.requireActive(me)
    if (this.friendEdge(me.id, who)?.status !== 'accepted' || this.isBlockedEither(me.id, who)) throw new StoreError('forbidden')
    if (t.bannedIds?.includes(who)) { if (t.createdBy !== me.id) throw new StoreError('forbidden'); t.bannedIds = t.bannedIds.filter((x) => x !== who) }
    if (t.memberIds.includes(who)) throw new StoreError('forbidden')
    t.memberIds.push(who)
    this.state.notices.push({ id: newId('n'), memberId: who, text: `${me.nickname}: "${t.title}"`.slice(0, 80), link: `/chat/${t.id}`, read: false, createdAt: this.now() })
    this.save()
  }
  leaveRoom(threadId: string) {
    const me = this.requireMe(); const t = this.thread(threadId)
    if (t && t.kind === 'group') { t.memberIds = t.memberIds.filter((x) => x !== me.id); if (t.createdBy === me.id) t.createdBy = t.memberIds[0] ?? null; this.save() }
  }
  thread(id: string) { return this.state.threads.find((t) => t.id === id) ?? null }
  openRooms(): Thread[] { return this.state.threads.filter((t) => t.kind === 'group' && t.id !== PLAZA_ROOM) }
  myThreads(): Thread[] {
    const me = this.state.currentMemberId; if (!me) return []
    return this.state.threads.filter((t) => t.memberIds.includes(me) && !(t.kind !== 'group' && this.isBlockedEither(me, t.memberIds.find((x) => x !== me) ?? '')))
      .sort((a, b) => this.lastActivity(b.id) - this.lastActivity(a.id))
  }
  private lastActivity(threadId: string) { const ms = this.messagesOf(threadId); return ms.length ? ms[ms.length - 1].createdAt : (this.thread(threadId)?.createdAt ?? 0) }
  findMessage(id: string): Message | null { return this.state.messages.find((m) => m.id === id) ?? null }
  messagesOf(threadId: string): Message[] { return this.state.messages.filter((m) => m.threadId === threadId) }
  lastMessage(threadId: string): Message | null { const ms = this.messagesOf(threadId); return ms.length ? ms[ms.length - 1] : null }
  send(threadId: string, text: string): Message {
    const me = this.requireMe(); const t = this.thread(threadId)
    if (!t) throw new StoreError('not_found')
    if (!t.memberIds.includes(me.id)) throw new StoreError('not_member')
    if (!text.trim()) throw new StoreError('empty')
    this.requireActive(me)
    if (t.kind !== 'group') {
      const other = t.memberIds.find((x) => x !== me.id)
      if (other && this.isBlockedEither(me.id, other)) throw new StoreError('blocked')
    }
    const msg: Message = { id: newId('g'), threadId, senderId: me.id, text: text.trim(), lang: detectLang(text, me.language), createdAt: this.now() }
    this.state.messages.push(msg)
    for (const id of t.memberIds) if (id !== me.id) this.state.notices.push({ id: newId('n'), memberId: id, text: `${me.nickname}: ${msg.text.slice(0, 60)}`, link: `/chat/${threadId}`, read: false, createdAt: msg.createdAt })
    this.state.reads[`${threadId}:${me.id}`] = msg.createdAt
    this.save(); return msg
  }
  /** 사진·파일·음성·일정·통화 기록·답장(시험 모드). 서버 규칙과 같게: 글자는 비면 안 되고, 일정은 대기 상태로 시작. */
  sendRich(threadId: string, input: { kind: MessageKind; text?: string; replyTo?: string | null; meta?: Record<string, unknown> }): Message {
    const me = this.requireMe(); const t = this.thread(threadId)
    if (!t) throw new StoreError('not_found')
    if (!t.memberIds.includes(me.id)) throw new StoreError('not_member')
    const text = (input.text ?? '').trim(); if (input.kind === 'text' && !text) throw new StoreError('empty')
    this.requireActive(me)
    if (t.kind !== 'group') { const other = t.memberIds.find((x) => x !== me.id); if (other && this.isBlockedEither(me.id, other)) throw new StoreError('blocked') }
    if (input.replyTo && !this.state.messages.some((m) => m.id === input.replyTo && m.threadId === threadId)) throw new StoreError('not_found')
    const meta = input.kind === 'appointment' ? { ...input.meta, state: 'pending' } : input.meta ?? {}
    const msg: Message = { id: newId('g'), threadId, senderId: me.id, text, lang: detectLang(text, me.language), createdAt: this.now(), kind: input.kind, replyTo: input.replyTo ?? null, meta, editedAt: null, deletedAt: null }
    this.state.messages.push(msg)
    const label = { image: '📷', video: '🎞', file: '📎', voice: '🎤', appointment: '📅', call: '📞', text: text }[input.kind]
    for (const id of t.memberIds) if (id !== me.id) this.state.notices.push({ id: newId('n'), memberId: id, text: `${me.nickname}: ${label}`.slice(0, 80), link: `/chat/${threadId}`, read: false, createdAt: this.now() })
    this.state.reads[`${threadId}:${me.id}`] = msg.createdAt
    this.save(); return msg
  }
  private ownMessage(id: string): Message {
    const me = this.requireMe(); const m = this.state.messages.find((x) => x.id === id)
    if (!m || m.senderId !== me.id) throw new StoreError('forbidden')
    return m
  }
  editMessage(id: string, text: string) {
    const m = this.ownMessage(id); this.requireActive(this.requireMe())
    if ((m.kind ?? 'text') !== 'text' || m.deletedAt) throw new StoreError('forbidden')
    if (this.now() - m.createdAt > 24 * 3600 * 1000) throw new StoreError('forbidden')
    if (!text.trim()) throw new StoreError('empty')
    m.text = text.trim(); m.lang = detectLang(m.text, this.requireMe().language); m.editedAt = this.now(); this.save()
  }
  /** 지운 첨부의 경로를 돌려준다(저장소 파일도 지우도록). */
  deleteMessage(id: string): string | undefined { const m = this.ownMessage(id); const p = m.meta?.path; m.text = ''; m.meta = {}; m.deletedAt = m.deletedAt ?? this.now(); this.save(); return typeof p === 'string' ? p : undefined }
  respondAppointment(id: string, answer: 'accepted' | 'declined') {
    const me = this.requireMe(); const m = this.state.messages.find((x) => x.id === id)
    if (!m || m.kind !== 'appointment' || m.senderId === me.id || !this.thread(m.threadId)?.memberIds.includes(me.id)) throw new StoreError('forbidden')
    this.requireActive(me)
    if (m.deletedAt || m.meta?.state !== 'pending') throw new StoreError('forbidden')
    m.meta = { ...m.meta, state: answer }; this.save()
  }
  markRead(threadId: string) {
    const me = this.me(); if (!me) return
    this.state.reads[`${threadId}:${me.id}`] = this.now() + 1
    this.save()
  }
  readAt(threadId: string, memberId: string): number { return this.state.reads[`${threadId}:${memberId}`] ?? 0 }
  unreadCount(threadId: string): number {
    const me = this.state.currentMemberId; if (!me) return 0
    const seen = this.state.reads[`${threadId}:${me}`] ?? 0
    return this.messagesOf(threadId).filter((m) => m.senderId !== me && m.createdAt > seen).length
  }

  // ── 친구·차단·신고 ──
  requestFriend(otherId: string) {
    const me = this.requireMe(); this.requireActive(me); if (otherId === me.id) throw new StoreError('self')
    if (this.isBlockedEither(me.id, otherId)) throw new StoreError('blocked')
    const ex = this.friendEdge(me.id, otherId)
    if (ex) { if (ex.status === 'pending' && ex.a === otherId) ex.status = 'accepted'; this.save(); return }
    this.state.friends.push({ a: me.id, b: otherId, status: 'pending' })
    this.state.notices.push({ id: newId('n'), memberId: otherId, text: `${me.nickname} →`, link: '/me', read: false, createdAt: this.now() })
    this.save()
  }
  acceptFriend(otherId: string) { const me = this.requireMe(); const e = this.friendEdge(me.id, otherId); if (e && e.b === me.id) { e.status = 'accepted'; this.save() } }
  removeFriend(otherId: string) { const me = this.requireMe(); this.state.friends = this.state.friends.filter((f) => !((f.a === me.id && f.b === otherId) || (f.a === otherId && f.b === me.id))); this.save() }
  friendEdge(x: string, y: string) { return this.state.friends.find((f) => (f.a === x && f.b === y) || (f.a === y && f.b === x)) ?? null }
  friendsOf(): { member: Member; status: 'pending-in' | 'pending-out' | 'accepted' }[] {
    const me = this.state.currentMemberId; if (!me) return []
    const out: { member: Member; status: 'pending-in' | 'pending-out' | 'accepted' }[] = []
    for (const f of this.state.friends) {
      if (f.a !== me && f.b !== me) continue
      const other = this.member(f.a === me ? f.b : f.a); if (!other) continue
      out.push({ member: other, status: f.status === 'accepted' ? 'accepted' : f.a === me ? 'pending-out' : 'pending-in' })
    }
    return out
  }
  block(targetId: string) {
    const me = this.requireMe(); if (targetId === me.id) throw new StoreError('self')
    if (!this.state.blocks.some((b) => b.by === me.id && b.target === targetId)) this.state.blocks.push({ by: me.id, target: targetId })
    this.state.friends = this.state.friends.filter((f) => !((f.a === me.id && f.b === targetId) || (f.a === targetId && f.b === me.id)))
    this.save()
  }
  unblock(targetId: string) { const me = this.requireMe(); this.state.blocks = this.state.blocks.filter((b) => !(b.by === me.id && b.target === targetId)); this.save() }
  isBlockedEither(x: string | null, y: string | null) { return !!x && !!y && this.state.blocks.some((b) => (b.by === x && b.target === y) || (b.by === y && b.target === x)) }
  blockedByMe(): Member[] { const me = this.state.currentMemberId; return this.state.blocks.filter((b) => b.by === me).map((b) => this.member(b.target)).filter((m): m is Member => !!m) }
  // ── 관리자(시험 모드에서도 같은 규칙: 권한이 없으면 forbidden) ──
  private requireAdmin(): Member { const m = this.requireMe(); if (m.role !== 'admin') throw new StoreError('forbidden'); return m }
  /** 직원 이상(직원·관리자): 공고·신고·회원 보기 */
  private requireStaff(): Member { const m = this.requireMe(); if (m.role !== 'staff' && m.role !== 'admin') throw new StoreError('forbidden'); return m }
  adminReports() { this.requireStaff(); return this.state.reports.map((r) => ({ ...r, status: r.status ?? 'open' })).sort((a, b) => b.createdAt - a.createdAt) }
  adminResolveReport(id: string) { this.requireStaff(); const r = this.state.reports.find((x) => x.id === id); if (r) { r.status = 'resolved'; this.save() } }
  /** 검수 목록·숫자: 서버 함수(admin_listings·admin_listing_stats)와 같은 규칙(adminQuery) */
  adminListings(q: AdminListingQuery): AdminListingPage { this.requireStaff(); return queryListings(this.state.listings, q) }
  adminListingStats(): AdminStats { this.requireStaff(); return listingStats(this.state.listings, this.state.reports.filter((r) => (r.status ?? 'open') === 'open').length, this.now()) }
  /** 바뀐 칸의 전후 값을 이력에 남긴다(서버는 트리거 listings_staff_log 한 곳). 작성자 본인 수정은 남기지 않는다. */
  private logListing(me: Member, l: Listing, before: Listing) {
    if (me.id === l.ownerId) return
    const keys = ['title', 'desc', 'price', 'city', 'address', 'hidden'] as const; const b: Record<string, unknown> = {}; const a: Record<string, unknown> = {}
    for (const k of keys) if (before[k] !== l[k]) { b[k] = before[k]; a[k] = l[k] }
    if (JSON.stringify(before.attrs.trashed) !== JSON.stringify(l.attrs.trashed)) { b['attrs.trashed'] = before.attrs.trashed ?? null; a['attrs.trashed'] = l.attrs.trashed ?? null }
    if (!Object.keys(a).length) return
    const action = !before.attrs.trashed && l.attrs.trashed ? 'listing_trash' : before.attrs.trashed && !l.attrs.trashed ? 'listing_restore' : 'listing_edit'
    ;(this.state.adminLog ??= []).push({ id: newId('a'), at: this.now(), action, actorId: me.id, listingId: l.id, before: b, after: a })
  }
  private change(me: Member, l: Listing, fn: (l: Listing) => void) { const before = { ...l, attrs: { ...l.attrs } }; fn(l); this.logListing(me, l, before) }
  adminSetHidden(id: string, hidden: boolean) { const me = this.requireStaff(); const l = this.listing(id); if (l) { this.change(me, l, (x) => { x.hidden = hidden }); this.save() } }
  adminEditListing(id: string, p: ListingPatch, version?: string) {
    const me = this.requireStaff(); const l = this.listing(id); if (!l) throw new StoreError('not_found')
    if (version && (l.version ?? '') !== version) throw new StoreError('conflict')
    this.change(me, l, (x) => {
      if (p.title !== undefined) x.title = p.title.trim(); if (p.desc !== undefined) x.desc = p.desc.trim(); if (p.price !== undefined) x.price = p.price.trim()
      if (p.city !== undefined) x.city = p.city.trim(); if (p.address !== undefined) x.address = p.address.trim()
    })
    l.version = new Date(this.now()).toISOString() + `#${newId('v')}`; this.save()
  }
  /** 일괄 처리: DB 함수 staff_bulk_listings 와 같은 규칙(대상 상태가 아니면 건너뜀, 200건까지, 휴지통 = 숨김 + attrs.trashed, 줄은 지우지 않음) */
  adminBulkListings(ids: string[], action: BulkAction, reason = ''): number {
    const me = this.requireStaff(); if (!ids.length || ids.length > BULK_MAX) throw new StoreError('empty')
    let n = 0
    for (const l of this.state.listings.filter((x) => ids.includes(x.id))) {
      const st = statusOf(l)
      const ok = action === 'publish' ? st === 'hidden' : action === 'hide' ? st === 'public' : action === 'trash' ? st !== 'trash' : st === 'trash'
      if (!ok) continue
      this.change(me, l, (x) => {
        if (action === 'publish') x.hidden = false
        else if (action === 'hide') x.hidden = true
        else if (action === 'trash') { x.attrs = { ...x.attrs, trashed: { by: me.id, at: new Date(this.now()).toISOString(), reason: reason.slice(0, 200), was_hidden: x.hidden } }; x.hidden = true }
        else { const t = x.attrs.trashed as { was_hidden?: boolean }; const { trashed: _t, ...rest } = x.attrs; x.attrs = rest; x.hidden = !!t.was_hidden }
      })
      l.version = new Date(this.now()).toISOString() + `#${newId('v')}`; n++
    }
    this.save(); return n
  }
  adminTrashListing(id: string, reason: string) { if (!this.listing(id)) { this.requireStaff(); throw new StoreError('not_found') } this.adminBulkListings([id], 'trash', reason) }
  adminRestoreListing(id: string) {
    this.requireStaff(); const l = this.listing(id); if (!l) throw new StoreError('not_found')
    if (!l.attrs.trashed) throw new StoreError('empty'); this.adminBulkListings([id], 'restore')
  }
  adminActionLog(limit: number, offset: number): { rows: ActionLogRow[]; total: number } {
    this.requireAdmin(); const all = [...(this.state.adminLog ?? [])].reverse()
    return { total: all.length, rows: all.slice(offset, offset + limit).map((x) => ({ ...x, actor: this.member(x.actorId)?.nickname ?? '', listingTitle: x.listingId ? this.listing(x.listingId)?.title ?? null : null, target: null, detail: { before: x.before, after: x.after } })) }
  }
  adminSetRole(id: string, role: Role) {
    const me = this.requireAdmin(); const m = this.member(id); if (!m) throw new StoreError('not_found')
    if (m.id === me.id) throw new StoreError('self'); m.role = role; this.save()
  }
  adminSuspend(id: string, until: number | null) {
    this.requireAdmin(); const m = this.member(id); if (!m) throw new StoreError('not_found')
    if (m.role === 'admin') throw new StoreError('forbidden')
    if (until !== null && until <= this.now()) throw new StoreError('empty')
    m.suspendedUntil = until; this.save()
  }
  /** 정지 중이면 새 글·대화·친구 요청을 막는다(DB 정책과 같은 규칙). */
  private requireActive(m: Member) { if (m.suspendedUntil && m.suspendedUntil > this.now()) throw new StoreError('suspended') }
  // ── 환율(급여 동 환산) — 읽기만. 실제 DB는 서버가 하루 한 번 갱신(api/rates-refresh.js), 로컬은 저장된 값(state.rates)만 보인다. ──
  exchangeRates(): ExchangeRate[] { return [...(this.state.rates ?? [])] }
  adminMembers(): Member[] { this.requireStaff(); return [...this.state.members].sort((a, b) => b.createdAt - a.createdAt) }
  report(targetKind: ReportKind, targetId: string, reason: string) {
    const me = this.requireMe(); if (!reason.trim()) throw new StoreError('empty')
    this.state.reports.push({ id: newId('r'), reporterId: me.id, targetKind, targetId, reason: reason.trim(), createdAt: this.now() }); this.save()
  }

  // ── 질문/답변(DB 함수 qna_*와 같은 규칙) ──
  private qs() { return (this.state.questions ??= []) }
  private as() { return (this.state.answers ??= []) }
  private seen(ownerId: string) { const me = this.state.currentMemberId; return !me || !this.isBlockedEither(me, ownerId) }
  private answersOf(q: LocalQuestion) { return this.as().filter((a) => a.questionId === q.id && !a.hidden && this.seen(a.ownerId)).sort((x, y) => Number(y.id === q.bestId) - Number(x.id === q.bestId) || y.helpful.length - x.helpful.length || x.createdAt - y.createdAt) }
  private answerBy(id: string): LocalAnswer { const a = this.as().find((x) => x.id === id && !x.hidden); if (!a) throw new StoreError('not_found'); return a }
  questions(q: QuestionQuery = {}): { total: number; rows: QuestionRow[] } {
    const n = q.perPage ?? 10; const at = ((q.page ?? 1) - 1) * n
    const all = this.qs().filter((x) => !x.hidden && this.seen(x.ownerId) && (!q.topic || x.topic === q.topic) && matchesQuery(`${x.title} ${x.body}`, q.query ?? '')).map((x) => ({ x, a: this.answersOf(x) })).filter((r) => !q.open || !r.a.length).sort((l, r) => r.x.createdAt - l.x.createdAt)
    return { total: all.length, rows: all.slice(at, at + n).map(({ x, a }) => ({ id: x.id, topic: x.topic, title: x.title, lead: (a[0]?.body ?? x.body).slice(0, 160), imageUrl: x.imageUrl, lang: x.lang, answers: a.length, createdAt: x.createdAt })) }
  }
  question(id: string): Question | null {
    const x = this.qs().find((y) => y.id === id && !y.hidden && this.seen(y.ownerId)); if (!x) return null
    const me = this.state.currentMemberId ?? ''; const name = (m: string) => this.member(m)?.nickname ?? ''
    return { id: x.id, topic: x.topic, title: x.title, body: x.body, imageUrl: x.imageUrl, lang: x.lang, ownerId: x.ownerId, ownerName: name(x.ownerId), bestId: x.bestId, createdAt: x.createdAt, answers: this.answersOf(x).map((a) => ({ id: a.id, body: a.body, lang: a.lang, helpful: a.helpful.length, voted: a.helpful.includes(me), ownerId: a.ownerId, ownerName: name(a.ownerId), createdAt: a.createdAt })) }
  }
  askQuestion(q: { topic: QnaTopic; title: string; body: string; imageUrl?: string | null }): string {
    const me = this.requireMe(); this.requireActive(me); if (q.title.trim().length < 4) throw new StoreError('empty')
    const x: LocalQuestion = { id: newId('q'), ownerId: me.id, topic: q.topic, title: q.title.trim(), body: q.body.trim(), imageUrl: q.imageUrl ?? null, lang: detectLang(`${q.title} ${q.body}`, me.language), bestId: null, hidden: false, createdAt: this.now() }
    this.qs().push(x); this.save(); return x.id
  }
  answerQuestion(id: string, body: string) {
    const me = this.requireMe(); this.requireActive(me); const x = this.qs().find((y) => y.id === id && !y.hidden && this.seen(y.ownerId)); if (!x) throw new StoreError('not_found')
    if (body.trim().length < 2) throw new StoreError('empty')
    this.as().push({ id: newId('a'), questionId: id, ownerId: me.id, body: body.trim(), lang: detectLang(body, me.language), helpful: [], hidden: false, createdAt: this.now() })
    if (x.ownerId !== me.id) this.state.notices.push({ id: newId('n'), memberId: x.ownerId, text: `💬 ${x.title}`.slice(0, 80), link: `/qna/${id}`, read: false, createdAt: this.now() })
    this.save()
  }
  pickAnswer(id: string) {
    const me = this.requireMe(); this.requireActive(me); const a = this.answerBy(id); if (a.ownerId === me.id) throw new StoreError('self')
    const x = this.qs().find((y) => y.id === a.questionId); if (!x || x.ownerId !== me.id) throw new StoreError('forbidden')
    x.bestId = x.bestId === id ? null : id; this.save()
  }
  toggleHelpful(id: string) {
    const me = this.requireMe(); this.requireActive(me); const a = this.answerBy(id); if (a.ownerId === me.id) throw new StoreError('self')
    a.helpful = a.helpful.includes(me.id) ? a.helpful.filter((m) => m !== me.id) : [...a.helpful, me.id]; this.save()
  }
  removeQna(id: string) {
    const me = this.requireMe(); const x = this.qs().find((y) => y.id === id) ?? this.as().find((y) => y.id === id)
    if (!x || (x.ownerId !== me.id && me.role === 'user')) throw new StoreError('forbidden')
    x.hidden = true; for (const q of this.qs()) if (q.bestId === id) q.bestId = null
    this.save()
  }

  // ── 등록(일자리·생활 공통) ──
  createListing(input: { kind: ListingKind; title: string; desc: string; price: string; city: string; country?: string; attrs?: Record<string, unknown>; imageUrl?: string | null; address?: string; lat?: number | null; lng?: number | null; expiresAt?: number | null; alwaysOpen?: boolean }): Listing {
    const me = this.requireMe(); this.requireActive(me); if (!input.title.trim()) throw new StoreError('empty')
    const l: Listing = { id: newId('l'), kind: input.kind, ownerId: me.id, title: input.title.trim(), desc: input.desc.trim(), price: input.price.trim(), city: input.city.trim(), country: input.country ?? '', attrs: input.attrs ?? {}, imageUrl: input.imageUrl ?? null, address: (input.address ?? '').trim(), lat: input.lat ?? null, lng: input.lng ?? null, hidden: false, createdAt: this.now(), expiresAt: input.expiresAt ?? null, alwaysOpen: !input.expiresAt && !!input.alwaysOpen }
    this.state.listings.push(l); this.save(); return l
  }
  listings(kind?: ListingKind, query = ''): Listing[] {
    const me = this.state.currentMemberId
    return this.state.listings.filter((l) => !l.hidden && (l.ownerId === me || !isExpired(l, this.now())) && !this.isBlockedEither(me, l.ownerId) && (!kind || l.kind === kind) && matchesQuery(`${l.title} ${l.desc} ${l.city}`, query)).sort((a, b) => b.createdAt - a.createdAt)
  }
  listing(id: string) { return this.state.listings.find((l) => l.id === id) ?? null }
  hideListing(id: string) { const me = this.requireMe(); const l = this.listing(id); if (l && l.ownerId === me.id) { l.hidden = true; this.save() } }
  /** 모집 기간을 업체(작성자)가 정한다: 날짜(연장·변경, 상한 없음) / 상시 채용 / 미기재 / 지금(채용 마감). 상시와 마감일은 함께 두지 않는다(DB 제약과 같음). */
  setRecruitPeriod(id: string, p: { expiresAt: number | null; alwaysOpen: boolean }) {
    const me = this.requireMe(); const l = this.listing(id); if (!l || l.ownerId !== me.id) throw new StoreError('not_found')
    l.expiresAt = p.expiresAt; l.alwaysOpen = p.expiresAt === null && p.alwaysOpen; this.save()
  }

  // ── 지원(DB 함수 apply_listing·set_application_status와 같은 규칙) ──
  apply(listingId: string, message = ''): string {
    const me = this.requireMe(); this.requireActive(me); const l = this.listing(listingId); const msg = message.trim()
    if (msg.length > 1000) throw new StoreError('empty')
    if (!l || l.hidden || isExpired(l, this.now()) || this.isBlockedEither(me.id, l.ownerId)) throw new StoreError('not_found')
    if (l.ownerId === me.id) throw new StoreError('own_listing')
    if ('source' in l.attrs) throw new StoreError('external_listing')
    const apps = (this.state.applications ??= []); const old = apps.find((a) => a.listingId === l.id && a.applicantId === me.id)
    if (old && old.status !== 'withdrawn') throw new StoreError('already_applied')
    const now = this.now(); const a: Application = old ?? { id: newId('a'), listingId: l.id, applicantId: me.id, ownerId: l.ownerId, message: '', status: 'submitted', createdAt: now, updatedAt: now }
    Object.assign(a, { message: msg, status: 'submitted', createdAt: now, updatedAt: now }); if (!old) apps.push(a)
    this.state.notices.push({ id: newId('n'), memberId: l.ownerId, text: `📝 ${l.title}`.slice(0, 80), link: '/jobs/hiring', read: false, createdAt: now })
    this.save(); return a.id
  }
  myApplications(): Application[] { const me = this.state.currentMemberId; return (this.state.applications ?? []).filter((a) => a.applicantId === me).sort((a, b) => b.createdAt - a.createdAt) }
  receivedApplications(): Application[] { const me = this.state.currentMemberId; return (this.state.applications ?? []).filter((a) => a.ownerId === me).sort((a, b) => b.createdAt - a.createdAt) }
  setApplicationStatus(id: string, s: ApplicationStatus) {
    const me = this.requireMe(); const a = (this.state.applications ?? []).find((x) => x.id === id)
    if (!a || (me.id !== a.ownerId && me.id !== a.applicantId)) throw new StoreError('not_found')
    if (me.id === a.ownerId && (s === 'viewed' || s === 'accepted' || s === 'rejected')) {
      if (a.status === 'withdrawn') throw new StoreError('withdrawn')
      if (s === 'viewed' && a.status !== 'submitted') return
    } else if (me.id === a.applicantId && s === 'withdrawn') {
      if (a.status !== 'submitted' && a.status !== 'viewed') throw new StoreError('decided')
    } else throw new StoreError('forbidden')
    if (a.status === s) return
    a.status = s; a.updatedAt = this.now()
    if (s === 'accepted' || s === 'rejected') this.state.notices.push({ id: newId('n'), memberId: a.applicantId, text: `${s === 'accepted' ? '✅' : '❌'} ${this.listing(a.listingId)?.title ?? ''}`.slice(0, 80), link: '/jobs/applied', read: false, createdAt: this.now() })
    this.save()
  }
  myListings(): Listing[] { const me = this.state.currentMemberId; return this.state.listings.filter((l) => l.ownerId === me && !l.hidden) }

  // ── 관심·알림 ──
  toggleFavorite(ref: string) {
    const me = this.requireMe(); const i = this.state.favorites.findIndex((f) => f.memberId === me.id && f.ref === ref)
    if (i >= 0) this.state.favorites.splice(i, 1); else this.state.favorites.push({ memberId: me.id, ref } as Favorite)
    this.save()
  }
  isFavorite(ref: string) { const me = this.state.currentMemberId; return this.state.favorites.some((f) => f.memberId === me && f.ref === ref) }
  favorites(): string[] { const me = this.state.currentMemberId; return this.state.favorites.filter((f) => f.memberId === me).map((f) => f.ref) }
  notices() { const me = this.state.currentMemberId; return this.state.notices.filter((n) => n.memberId === me).sort((a, b) => b.createdAt - a.createdAt) }
  unreadNotices() { return this.notices().filter((n) => !n.read).length }
  markNoticesRead() { const me = this.state.currentMemberId; this.state.notices.forEach((n) => { if (n.memberId === me) n.read = true }); this.save() }

  // ── 통합 검색(1차: 등록물·사람) ──
  search(q: string): { listings: Listing[]; people: Character[]; rooms: Thread[] } {
    const t = q.trim().toLowerCase(); if (!t) return { listings: [], people: [], rooms: [] }
    return { listings: this.listings(undefined, t), people: this.findPeople({ name: t }), rooms: this.openRooms().filter((r) => r.title.toLowerCase().includes(t)) }
  }
}
