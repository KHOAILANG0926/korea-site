// DB 설정이 없을 때(개발·단위 시험) 쓰는 저장소: 브라우저 localStorage. 실제 서비스 검증으로 치지 않는다.
import { LocalStore, type StorageLike } from './localStore'
import { RepoError } from './errors'
import { createLocalRealtime } from './realtime'
import type { ConversationData, FriendEntry, FriendStatus, ListingQuery, PersonHit, Repo, ReportRow, ThreadSummary } from './repo'
import { LISTING_PAGE } from './repo'
import { blobToDataUrl, resizeAvatar, shrinkImage } from './files'
import { isListingRef, listingIdOf } from '../listings/ref'
import type { Listing, Member } from './types'

const translations = new Map<string, string>()
export function createLocalRepo(storage: StorageLike, session: StorageLike | null = null, now: () => number = Date.now): Repo & { store: LocalStore } {
  const s = new LocalStore(storage, now, session)
  // 다른 탭이 저장분을 바꾸면 바로 다시 읽어 화면에 알린다(시험 모드의 탭 간 실시간 — 바뀐 것이 있을 때만 갱신)
  if (typeof window !== 'undefined' && storage === window.localStorage) window.addEventListener('storage', () => s.sync())
  const needMe = () => { const m = s.me(); if (!m) throw new RepoError('not_signed_in'); return m }
  const files = new Map<string, string>() // 시험 모드 첨부(브라우저 메모리, 새로고침하면 사라짐)
  const ok = async <T>(fn: () => T): Promise<T> => { s.sync(); return fn() }
  const hits = (cs: ReturnType<LocalStore['findPeople']>): PersonHit[] => cs.map((character) => ({ character, online: s.isOnline(character.memberId) }))
  const repo: Repo & { store: LocalStore } = {
    store: s, mode: 'local', realtime: createLocalRealtime(),
    subscribe: s.subscribe,
    session: () => ok(() => { const m = s.me(); return m ? { id: m.id, email: null } : null }),
    signInGoogle: () => Promise.reject(new RepoError('unsupported', 'google')),
    signInEmail: () => Promise.reject(new RepoError('unsupported', 'email')),
    signUpEmail: (_e, _p, nickname, x) => ok(() => { s.signUp({ nickname, country: x?.country ?? 'KR', language: x?.language ?? 'ko' }); return 'signed-in' as const }),
    requestPasswordReset: () => Promise.reject(new RepoError('unsupported', 'reset')),
    updatePassword: () => Promise.reject(new RepoError('unsupported', 'password')),
    authInfo: async () => null,
    resendConfirmation: () => Promise.reject(new RepoError('unsupported')),
    changeEmail: () => Promise.reject(new RepoError('unsupported')),
    signOutEverywhere: async () => { s.signOut() },
    deleteAccount: () => Promise.reject(new RepoError('unsupported')),
    setAvatar: async (f) => { s.updateProfile({ avatarUrl: f ? await blobToDataUrl(await resizeAvatar(f)) : null }) },
    signOut: () => ok(() => s.signOut()),
    localMembers: () => ok(() => s.snapshot().members),
    localSwitch: (id) => ok(() => s.switchTo(id)),
    me: () => ok(() => s.me()),
    member: (id) => ok(() => s.member(id)),
    updateProfile: (p) => ok(() => s.updateProfile(p)),
    heartbeat: () => ok(() => s.heartbeat()),

    myCharacter: () => ok(() => { const m = s.me(); return m ? s.characterOf(m.id) : null }),
    saveCharacter: (c) => ok(() => void s.saveCharacter(c)),
    findPeople: (q) => ok(() => hits(s.findPeople(q))),
    onlinePeople: () => ok(() => hits(s.onlineCharacters())),
    rooms: () => ok(() => s.openRooms().map((t) => ({ ...t, memberCount: t.memberIds.length }))),

    openDirect: (id, kind = 'dm', ref = null) => ok(() => s.openDirect(id, kind, ref).id),
    createRoom: (t) => ok(() => s.createRoom(t).id),
    joinRoom: (id) => ok(() => s.joinRoom(id)),
    leaveRoom: (id) => ok(() => s.leaveRoom(id)),
    threads: () => ok((): ThreadSummary[] => {
      const me = needMe()
      return s.myThreads().map((thread) => {
        const otherId = thread.kind === 'group' ? null : thread.memberIds.find((x) => x !== me.id) ?? null
        return { thread, title: thread.kind === 'group' ? thread.title : (otherId ? s.member(otherId)?.nickname ?? '?' : '?'), otherId, last: s.lastMessage(thread.id), unread: s.unreadCount(thread.id), memberCount: thread.memberIds.length }
      })
    }),
    conversation: (id) => ok((): ConversationData | null => {
      const thread = s.thread(id); const me = s.me(); if (!thread || !me || !thread.memberIds.includes(me.id)) return null
      return { thread, members: thread.memberIds.map((x) => s.member(x)).filter((m): m is Member => !!m), messages: s.messagesOf(id), reads: Object.fromEntries(thread.memberIds.map((x) => [x, s.readAt(id, x)])) }
    }),
    kickMember: (t, who) => ok(() => s.kickMember(t, who)),
    inviteToRoom: (t, who) => ok(() => s.inviteToRoom(t, who)),
    send: (id, t) => ok(() => void s.send(id, t)),
    sendRich: (id, input) => ok(() => void s.sendRich(id, input)),
    editMessage: (id, text) => ok(() => s.editMessage(id, text)),
    deleteMessage: (id) => ok(() => { const p = s.deleteMessage(id); const u = p ? files.get(p) : undefined; if (p && u) { URL.revokeObjectURL(u); files.delete(p) } }),
    respondAppointment: (id, a) => ok(() => s.respondAppointment(id, a)),
    // 시험 모드 번역(가짜, 운영 아님): 서버처럼 메시지 본문(DB)을 쓰고 메시지×언어로 저장해 재사용한다. 결과 모양 `[언어] 본문`.
    translate: (text, to, messageId) => ok(() => {
      const m = messageId ? s.findMessage(messageId) : null; const src = m ? m.text : text
      const k = `${messageId ?? ''}\u0000${to}\u0000${src}`; let v = translations.get(k); if (v === undefined) { v = `[${to}] ${src}`; translations.set(k, v) }
      return v
    }),
    uploadChatFile: (threadId, file, name) => ok(async () => { const path = `${threadId}/${s.me()?.id ?? ''}/local-${files.size + 1}`; files.set(path, URL.createObjectURL(file)); return { path, name, size: file.size, mime: file.type } }).then((p) => p),
    attachmentUrl: (path) => ok(() => files.get(path) ?? ''),
    markRead: (id) => ok(() => s.markRead(id)),

    friends: () => ok((): FriendEntry[] => s.friendsOf()),
    friendStatus: (other) => ok((): FriendStatus => { const me = needMe(); const e = s.friendEdge(me.id, other); return !e ? 'none' : e.status === 'accepted' ? 'accepted' : e.a === me.id ? 'pending-out' : 'pending-in' }),
    requestFriend: (id) => ok(() => s.requestFriend(id)),
    acceptFriend: (id) => ok(() => s.acceptFriend(id)),
    removeFriend: (id) => ok(() => s.removeFriend(id)),
    block: (id) => ok(() => s.block(id)),
    unblock: (id) => ok(() => s.unblock(id)),
    blocked: () => ok(() => s.blockedByMe()),
    report: (k, id, r) => ok(() => s.report(k, id, r)),

    createListing: (i) => ok(() => { const l = s.createListing(i); if (i.imageUrl) { l.imageUrl = i.imageUrl } return l }),
    listings: (q: ListingQuery = {}) => ok(() => s.listings(undefined, q.query ?? '').filter((l) => (!q.kinds || q.kinds.includes(l.kind)) && (!q.ownerId || l.ownerId === q.ownerId) && (!q.country || !l.country || l.country === q.country) && (!q.city || l.city === q.city)).slice((q.page ?? 0) * LISTING_PAGE, ((q.page ?? 0) + 1) * LISTING_PAGE)),
    listing: (id) => ok(() => s.listing(id)),
    hideListing: (id) => ok(() => s.hideListing(id)),
    setRecruitPeriod: (id, p) => ok(() => s.setRecruitPeriod(id, p)),
    apply: (id, m) => ok(() => s.apply(id, m)),
    myApplications: () => ok(() => s.myApplications()),
    receivedApplications: () => ok(() => s.receivedApplications()),
    setApplicationStatus: (id, st) => ok(() => s.setApplicationStatus(id, st)),

    questions: (q) => ok(() => s.questions(q)),
    question: (id) => ok(() => s.question(id)),
    askQuestion: (q) => ok(() => s.askQuestion(q)),
    answerQuestion: (id, b) => ok(() => s.answerQuestion(id, b)),
    pickAnswer: (id) => ok(() => s.pickAnswer(id)),
    toggleHelpful: (id) => ok(() => s.toggleHelpful(id)),
    removeQna: (id) => ok(() => s.removeQna(id)),

    favoriteIds: () => ok(() => s.favorites()),
    toggleFavorite: (ref) => ok(() => s.toggleFavorite(ref)),
    favoriteListings: () => ok(() => s.favorites().filter(isListingRef).map((r) => s.listing(listingIdOf(r))).filter((l): l is Listing => !!l && !l.hidden)),
    notices: () => ok(() => s.notices()),
    markNoticesRead: () => ok(() => s.markNoticesRead()),

    uploadImage: async (file) => blobToDataUrl(await shrinkImage(file)),

    adminReports: () => ok((): ReportRow[] => s.adminReports()),
    adminResolveReport: (id) => ok(() => s.adminResolveReport(id)),
    adminHideListing: (id) => ok(() => s.adminSetHidden(id, true)),
    adminListings: (q) => ok(() => s.adminListings(q)),
    adminListingStats: () => ok(() => s.adminListingStats()),
    adminBulkListings: (ids, action, reason) => ok(() => s.adminBulkListings(ids, action, reason)),
    adminActionLog: (limit, offset) => ok(() => s.adminActionLog(limit, offset)),
    adminSetHidden: (id, h) => ok(() => s.adminSetHidden(id, h)),
    exchangeRates: () => ok(() => s.exchangeRates()),
    adminSetRole: (id, role) => ok(() => s.adminSetRole(id, role)),
    adminEditListing: (id, p, v) => ok(() => s.adminEditListing(id, p, v)),
    adminTrashListing: (id, reason) => ok(() => s.adminTrashListing(id, reason)),
    adminRestoreListing: (id) => ok(() => s.adminRestoreListing(id)),
    adminSuspend: (id, until) => ok(() => s.adminSuspend(id, until)),
    adminMembers: () => ok((): Member[] => s.adminMembers()),
  }
  return repo
}
