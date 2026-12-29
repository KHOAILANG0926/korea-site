// 전용 Supabase 프로젝트 저장소. 쓰기 권한은 DB의 RLS가 정한다(supabase/migrations). 여기서는 호출만 한다.
import { pollWhileBusy } from './translateWait'
import type { SearchIntent } from '../search/intent'
import { createSupabaseRealtime } from './realtime'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { RepoError, type RepoErrorCode } from './errors'
import { tokens } from './searchText'
import { validCoord } from '../geo/geo'
import { detectLang } from './detectLang'
import type { ConversationData, FriendEntry, FriendStatus, ListingQuery, PersonHit, Repo, ReportRow, ThreadSummary } from './repo'
import { LISTING_PAGE } from './repo'
import { blobToDataUrl, imagePath, resizeAvatar, shrinkImage } from './files'
import { reportError } from './errorBus'
import { sanitizeInternalRedirect } from '../auth/redirect'
import { isListingRef, listingIdOf } from '../listings/ref'
import { isExpired, type Answer, type Question, type QuestionRow, type Application, type Character, type ExchangeRate, type Listing, type Member, type Message, type Notice, type Thread } from './types'
import { ONLINE_MS, PLAZA_ROOM } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>
const t = (v: unknown) => (v ? Date.parse(String(v)) : 0)

function toMember(r: Row): Member {
  return { id: r.id, nickname: r.nickname, country: r.country, language: r.language, bio: r.bio ?? '', nationality: r.nationality ?? undefined, avatarUrl: r.avatar_url ?? null, phone: r.phone ?? undefined, termsAcceptedAt: r.terms_accepted_at ? t(r.terms_accepted_at) : null, marketingOptIn: !!r.marketing_opt_in, seeker: r.seeker ?? null, business: r.business ?? null, role: r.role === 'admin' || r.role === 'staff' ? r.role : 'user', createdAt: t(r.created_at), lastSeen: t(r.last_seen) }
}
/** 다른 회원도 읽을 수 있는 프로필 칸(#89 — 전화·약관·수신 동의는 본인 전용 함수로만). */
const PROFILE_COLS = 'id,nickname,country,language,bio,seeker,business,role,last_seen,created_at,nationality,avatar_url'
const toChar = (r: Row): Character => ({ memberId: r.member_id, name: r.name, age: r.age, gender: r.gender, city: r.city ?? '', updatedAt: t(r.updated_at) })
const toListing = (r: Row): Listing => ({ id: r.id, kind: r.kind, ownerId: r.owner_id, title: r.title, desc: r.description ?? '', price: r.price ?? '', city: r.city ?? '', country: r.country ?? '', attrs: r.attrs ?? {}, imageUrl: r.image_url ?? null, address: r.address ?? '', lat: r.lat ?? null, lng: r.lng ?? null, hidden: !!r.hidden, createdAt: t(r.created_at), expiresAt: r.expires_at ? t(r.expires_at) : null, alwaysOpen: !!r.always_open, ...(r.updated_at ? { version: String(r.updated_at) } : {}) })
const toApplication = (r: Row): Application => ({ id: r.id, listingId: r.listing_id, applicantId: r.applicant_id, ownerId: r.owner_id, message: r.message ?? '', status: r.status, createdAt: t(r.created_at), updatedAt: t(r.updated_at) })
const toMessage = (r: Row): Message => ({ id: String(r.id), threadId: r.thread_id, senderId: r.sender_id, text: r.body, lang: r.lang, createdAt: t(r.created_at), kind: r.kind ?? 'text', replyTo: r.reply_to == null ? null : String(r.reply_to), meta: r.meta ?? {}, editedAt: r.edited_at ? t(r.edited_at) : null, deletedAt: r.deleted_at ? t(r.deleted_at) : null })
const toNotice = (r: Row): Notice => ({ id: r.id, memberId: r.member_id, text: r.text, link: r.link ?? null, read: !!r.read, createdAt: t(r.created_at) })

const toQuestionRow = (r: Row): QuestionRow => ({ id: r.id, topic: r.topic, title: r.title, lead: r.lead ?? '', imageUrl: r.image_url ?? null, lang: r.lang, answers: Number(r.answers ?? 0), createdAt: t(r.created_at) })
const toQuestion = (r: Row): Question => ({ id: r.id, topic: r.topic, title: r.title, body: r.body ?? '', imageUrl: r.image_url ?? null, lang: r.lang, ownerId: r.owner_id, ownerName: r.owner_name ?? '', bestId: r.best_id ?? null, createdAt: t(r.created_at),
  answers: (r.answers ?? []).map((a: Row): Answer => ({ id: a.id, body: a.body, lang: a.lang, helpful: Number(a.helpful ?? 0), voted: !!a.voted, ownerId: a.owner_id, ownerName: a.owner_name ?? '', createdAt: t(a.created_at) })) })

/** 로그인·가입 오류를 화면이 고르는 코드로 바꾼다(Supabase 오류 코드/문구 기준). */
function authFail(error: { message: string; code?: string; status?: number } | null): void {
  if (!error) return
  const c = error.code ?? ''; const m = (error.message ?? '').toLowerCase()
  if (c === 'invalid_credentials' || m.includes('invalid login')) throw new RepoError('invalid_credentials')
  if (c === 'email_not_confirmed' || m.includes('not confirmed')) throw new RepoError('email_not_confirmed')
  if (c === 'over_request_rate_limit' || c === 'over_email_send_rate_limit' || error.status === 429 || m.includes('rate limit')) throw new RepoError('rate_limited')
  if (c === 'weak_password' || m.includes('password should')) throw new RepoError('weak_password')
  if (c === 'same_password' || m.includes('different from the old')) throw new RepoError('same_password')
  fail(error)
}
function fail(error: { message: string; code?: string } | null): void {
  if (!error) return
  const m = error.message ?? ''
  const known: RepoErrorCode[] = ['already_applied', 'own_listing', 'external_listing', 'decided', 'withdrawn', 'last_admin', 'not_signed_in', 'blocked', 'self', 'not_found', 'empty', 'forbidden']
  const hit = known.find((k) => m.includes(k))
  if (hit) throw new RepoError(hit)
  if (/too_many/.test(m)) throw new RepoError('rate_limited')
  if (/suspended/.test(m)) throw new RepoError('suspended', m)
  if (/not_member/.test(m)) throw new RepoError('not_member', m)
  if (/not_friend|banned|already_member|cannot_kick_self/.test(m)) throw new RepoError('forbidden', m)
  if (error.code === '42501' || /row-level security|permission denied/i.test(m)) throw new RepoError('forbidden', m)
  if (error.code === '23514') throw new RepoError('empty', m) // 길이·형식 검사 위반
  throw new RepoError('unknown', m)
}
const clean = (q: string) => q.replace(/[,()%*\\]/g, ' ').trim()

export function createSupabaseRepo(rawUrl: string, rawKey: string): Repo {
  // 환경변수에 줄바꿈·공백이 섞여 들어와도 연결되게 한다(키 끝 줄바꿈이 웹소켓 주소에 들어가면 실시간 접속이 401로 거절됨 — 2026-12-10 실서버 점검에서 확인).
  const url = rawUrl.trim(); const anonKey = rawKey.trim()
  const sb: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  const listeners = new Set<() => void>()
  const bump = () => listeners.forEach((l) => l())
  const rt = createSupabaseRealtime(sb)
  const TABLES = ['messages', 'notices', 'thread_members', 'threads', 'friends', 'listings', 'favorites'] as const // 지원 기록은 상대에게 알림(notices)이 같이 생겨 그 변경으로 갱신된다
  let started = false
  let trackedId = ''; let untrack: (() => void) | null = null
  let present = new Set<string>() // 광장 접속자(presence). 공통 실시간 연결 'app' 주제.
  const ensureRealtime = () => {
    if (started) return; started = true
    rt.changes(TABLES, bump)
    rt.presence('app', (keys) => { present = new Set(keys); bump() })
  }
  sb.auth.onAuthStateChange(() => bump())

  const zaloAppId = (import.meta.env as Record<string, string | undefined>).VITE_ZALO_APP_ID
  const PENDING_AVATAR = 'gh_pending_avatar'; const PENDING_BIZ = 'gh_pending_business'
  const uploadAvatarBlob = async (b: Blob): Promise<void> => {
    const me = await uid(); const path = `${me}/avatar-${Date.now()}.jpg`
    const up = await sb.storage.from('media').upload(path, b, { contentType: 'image/jpeg' }); fail(up.error as any)
    await mutate(() => sb.from('profiles').update({ avatar_url: sb.storage.from('media').getPublicUrl(path).data.publicUrl }).eq('id', me))
  }
  const flushPendingAvatar = async () => {
    const biz = localStorage.getItem(PENDING_BIZ)
    if (biz) { localStorage.removeItem(PENDING_BIZ); try { const me = await uid(); await mutate(() => sb.from('profiles').update({ business: { name: biz } }).eq('id', me)) } catch (e) { reportError(e) } }
    const d = localStorage.getItem(PENDING_AVATAR); if (!d) return
    localStorage.removeItem(PENDING_AVATAR)
    try { await uploadAvatarBlob(await (await fetch(d)).blob()) } catch (e) { reportError(e) }
  }
  const askGeocode = async (body: { address: string; suggest?: boolean }) => {
    const { data } = await sb.auth.getSession(); const token = data.session?.access_token
    const r = await fetch('/api/geocode', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }).catch(() => null)
    if (r?.status === 503) throw new RepoError('unsupported'); if (r?.status === 401) throw new RepoError('not_signed_in'); if (r?.status === 404) throw new RepoError('not_found')
    const j = r?.ok ? await r.json().catch(() => null) : null; if (!j) throw new RepoError('unknown'); return j
  }
  const uid = async (): Promise<string> => {
    const { data } = await sb.auth.getSession(); const id = data.session?.user.id
    if (!id) throw new RepoError('not_signed_in'); return id
  }
  const myLang = async () => { const { data } = await sb.from('profiles').select('language').eq('id', await uid()).maybeSingle(); return (data?.language as string) ?? 'ko' }
  const members = async (ids: string[]): Promise<Map<string, Member>> => {
    const map = new Map<string, Member>(); if (!ids.length) return map
    const { data, error } = await sb.from('profiles').select(PROFILE_COLS).in('id', [...new Set(ids)]); fail(error)
    for (const r of data ?? []) map.set(r.id, toMember(r)); return map
  }
  // 정지 정보: member_suspensions는 본인·관리자만 읽는다. 표가 아직 없거나 권한이 없으면 정지 없음으로 본다.
  let suspensionsTable = true // 표가 없는 서버(아직 미적용)에서는 한 번 확인한 뒤 다시 묻지 않는다
  const withSuspensions = async (list: Member[]): Promise<Member[]> => {
    if (!suspensionsTable) return list.map((x) => ({ ...x, suspendedUntil: null }))
    const r = await sb.from('member_suspensions').select('member_id, until').in('member_id', list.map((x) => x.id))
    if (r.error && (r.error.code === 'PGRST205' || r.error.code === '42P01')) suspensionsTable = false
    const m = new Map<string, number>(); for (const x of r.error ? [] : (r.data ?? [])) m.set(x.member_id, t(x.until))
    return list.map((x) => ({ ...x, suspendedUntil: m.get(x.id) ?? null }))
  }
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await sb.rpc(fn, args)
    if (error?.code === 'PGRST202') throw new RepoError('unsupported', fn) // 서버에 아직 적용되지 않은 기능
    fail(error); bump()
  }
  /** 값을 돌려받는 읽기 함수(DB 함수가 권한을 확인) */
  const rpcData = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await sb.rpc(fn, args)
    if (error?.code === 'PGRST202') throw new RepoError('unsupported', fn)
    fail(error); return data as T
  }
  const mutate = async <T>(fn: () => PromiseLike<{ data?: T; error: any }>): Promise<T | undefined> => { const { data, error } = await fn(); fail(error); bump(); return data }

  // 새 메시지 푸시: 저장된 메시지 번호로 서버에 한 번 요청(서버·DB가 받는 사람·중복을 정함). 실패해도 메시지 보내기는 성공으로 둔다.
  const notifyPush = async (row: { id?: unknown } | null | undefined) => {
    const id = Number(row?.id); if (!Number.isSafeInteger(id)) return
    const token = (await sb.auth.getSession()).data.session?.access_token; if (!token) return
    await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ messageId: id }) }).catch(() => null)
  }

  const peopleQuery = async (online: boolean, q: { name?: string; gender?: string; city?: string } = {}): Promise<PersonHit[]> => {
    const me = await uid()
    let query = sb.from('characters').select('*, profiles!inner(last_seen)').neq('member_id', me).limit(100)
    if (q.name?.trim()) query = query.ilike('name', `%${clean(q.name)}%`)
    if (q.gender) query = query.eq('gender', q.gender)
    if (q.city?.trim()) query = query.ilike('city', `%${clean(q.city)}%`)
    if (online) query = query.gte('profiles.last_seen', new Date(Date.now() - ONLINE_MS).toISOString())
    const { data, error } = await query; fail(error)
    const rows: Row[] = [...(data ?? [])]
    if (online && present.size) { // 지금 접속 중(presence)인데 마지막 접속 시각이 늦은 사람도 포함
      const extra = [...present].filter((id) => id !== me && !rows.some((r) => r.member_id === id))
      if (extra.length) { const { data: d2, error: e2 } = await sb.from('characters').select('*, profiles!inner(last_seen)').in('member_id', extra); fail(e2); rows.push(...(d2 ?? [])) }
    }
    return rows.map((r: Row) => ({ character: toChar(r), online: present.has(r.member_id) || Date.now() - t(r.profiles?.last_seen) < ONLINE_MS }))
  }

  const repo: Repo = {
    mode: 'supabase', realtime: rt,
    subscribe(fn) { listeners.add(fn); ensureRealtime(); return () => { listeners.delete(fn) } },

    async session() { const { data } = await sb.auth.getSession(); const u = data.session?.user; return u ? { id: u.id, email: u.email ?? null } : null },
    async signInGoogle() { const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }); fail(error) },
    async signInEmail(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); authFail(error); bump() },
    async signUpEmail(email, password, nickname, extra) {
      const data0: Row = { nickname, terms: 'true', ...(extra?.marketing ? { marketing: 'true' } : {}), ...(extra ? { country: extra.country, language: extra.language, nationality: extra.nationality || undefined, phone: extra.phone || undefined } : {}) }
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: data0, emailRedirectTo: window.location.origin } }); authFail(error); bump()
      if (extra?.avatar) {
        // 메일 확인 전에는 로그인 상태가 아니라 올릴 수 없다 → 줄인 사진을 이 기기에 잠시 두었다가 첫 로그인 때 올린다.
        try { const b = await resizeAvatar(extra.avatar); if (data.session) await uploadAvatarBlob(b); else localStorage.setItem(PENDING_AVATAR, await blobToDataUrl(b)) } catch (e) { reportError(e) }
      }
      if (extra?.business) { if (data.session) { try { await mutate(() => sb.from('profiles').update({ business: { name: extra.business } }).eq('id', data.session!.user.id)) } catch (e) { reportError(e) } } else localStorage.setItem(PENDING_BIZ, extra.business) }
      return data.session ? 'signed-in' : 'confirm-email'
    },
    async requestPasswordReset(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/reset` }); authFail(error) },
    async updatePassword(password) { const { error } = await sb.auth.updateUser({ password }); authFail(error); bump() },
    async authInfo() {
      const { data } = await sb.auth.getUser(); const u = data.user; if (!u) return null
      const providers = [...new Set((u.identities ?? []).map((i) => i.provider))]
      return { email: u.email?.endsWith('@zalo.invalid') ? null : (u.email ?? null), providers, emailConfirmed: !!u.email_confirmed_at }
    },
    async resendConfirmation(email) { const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } }); authFail(error) },
    async changeEmail(email) { const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: window.location.origin }); authFail(error) },
    async signOutEverywhere() { await sb.auth.signOut({ scope: 'global' }); bump() },
    async deleteAccount() { const { error } = await sb.rpc('delete_my_account'); fail(error); try { await sb.auth.signOut({ scope: 'local' }) } catch { /* 계정이 이미 없어 로그아웃 호출이 실패해도 무방 */ } bump() },
    async setAvatar(file) {
      if (!file) { await mutate(async () => sb.from('profiles').update({ avatar_url: null }).eq('id', await uid())); return }
      await uploadAvatarBlob(await resizeAvatar(file)); bump()
    },
    async signOut() { await sb.auth.signOut(); bump() },
    // Zalo 로그인(JOBI 구현 재사용: PKCE + state, 서버 /api/zalo-token이 코드를 교환하고 1회용 토큰을 준다). 설정이 없으면 이 기능은 없다.
    zalo: {
      async start(redirectTo) {
        if (!zaloAppId) throw new RepoError('unsupported', 'zalo not configured') // 설정 전: 버튼은 보이되 안내만 한다
        const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n))
        const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
        const verifier = b64(rnd(32)); const state = Array.from(rnd(16), (b) => b.toString(16).padStart(2, '0')).join('')
        sessionStorage.setItem('zalo_cv', verifier); sessionStorage.setItem('zalo_state', state)
        const safe = sanitizeInternalRedirect(redirectTo); if (safe) sessionStorage.setItem('zalo_redirect', safe); else sessionStorage.removeItem('zalo_redirect')
        const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
        window.location.href = `https://oauth.zaloapp.com/v4/permission?app_id=${zaloAppId}&redirect_uri=${encodeURIComponent(`${window.location.origin}/zalo-callback`)}&code_challenge=${challenge}&code_challenge_method=S256&state=${state}`
      },
      async finish(code, returned) {
        const verifier = sessionStorage.getItem('zalo_cv'); const saved = sessionStorage.getItem('zalo_state'); const back = sanitizeInternalRedirect(sessionStorage.getItem('zalo_redirect'))
        for (const k of ['zalo_cv', 'zalo_state', 'zalo_redirect']) sessionStorage.removeItem(k) // 1회용 값은 읽는 즉시 지운다
        if (!zaloAppId) throw new RepoError('unsupported', 'zalo not configured')
        if (!returned || !saved || returned !== saved || !code || !verifier) throw new RepoError('forbidden', 'zalo state')
        const r = await fetch('/api/zalo-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, app_id: zaloAppId }) })
        const d = (await r.json()) as { hashed_token?: string; error?: string }
        if (!d.hashed_token) throw new RepoError('unknown', d.error ?? 'zalo token')
        const { error } = await sb.auth.verifyOtp({ token_hash: d.hashed_token, type: 'magiclink' }); fail(error); bump()
        return back
      },
    },
    async me() { const { data } = await sb.auth.getSession(); const id = data.session?.user.id; if (!id) return null; await flushPendingAvatar(); const [r, own] = await Promise.all([sb.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle(), sb.rpc('my_private_profile').maybeSingle()]); fail(r.error); fail(own.error); return r.data ? (await withSuspensions([toMember({ ...(r.data as Row), ...((own.data as Row | null) ?? {}) })]))[0] : null },
    async member(id) { return (await members([id])).get(id) ?? null },
    async updateProfile(p) {
      const patch: Row = {}; const col: Record<string, string> = { avatarUrl: 'avatar_url', acceptTerms: 'terms_accepted_at', marketingOptIn: 'marketing_opt_in' }
      for (const [k, v] of Object.entries(p)) if (v !== undefined) patch[col[k] ?? k] = k === 'acceptTerms' ? (v ? new Date().toISOString() : null) : v
      const me = await uid(); await mutate(() => sb.from('profiles').update(patch).eq('id', me))
    },
    async heartbeat() { const id = (await sb.auth.getSession()).data.session?.user.id; if (id && trackedId !== id) { untrack?.(); trackedId = id; untrack = rt.track('app', id) } if (id) await sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', id) },

    async myCharacter() { const r = await sb.from('characters').select('*').eq('member_id', await uid()).maybeSingle(); fail(r.error); return r.data ? toChar(r.data) : null },
    async saveCharacter(c) { await mutate(async () => sb.from('characters').upsert({ member_id: await uid(), name: c.name.trim(), age: c.age, gender: c.gender, city: c.city.trim(), updated_at: new Date().toISOString() })) },
    findPeople: (q) => peopleQuery(false, q),
    onlinePeople: () => peopleQuery(true),
    async rooms() {
      const { data, error } = await sb.from('threads').select('*, thread_members(count)').eq('kind', 'group').neq('id', PLAZA_ROOM).order('created_at', { ascending: false }).limit(50); fail(error)
      return (data ?? []).map((r: Row) => ({ id: r.id, kind: 'group' as const, title: r.title, memberIds: [], ref: r.ref ?? null, createdAt: t(r.created_at), memberCount: r.thread_members?.[0]?.count ?? 0 }))
    },

    async openDirect(otherId, kind = 'dm', ref = null) { const { data, error } = await sb.rpc('open_direct', { other: otherId, p_kind: kind, p_ref: ref }); fail(error); bump(); return data as string },
    async createRoom(title) { const { data, error } = await sb.rpc('create_room', { p_title: title }); fail(error); bump(); return data as string },
    async joinRoom(threadId) { const me = await uid(); const r = await sb.from('thread_members').upsert({ thread_id: threadId, member_id: me }, { onConflict: 'thread_id,member_id', ignoreDuplicates: true }); fail(r.error); bump() },
    async leaveRoom(threadId) { const me = await uid(); await mutate(() => sb.from('thread_members').delete().eq('thread_id', threadId).eq('member_id', me)) },
    async threads() {
      const me = await uid()
      const { data, error } = await sb.from('thread_members').select('last_read_at, threads(id, kind, title, ref, created_at, thread_members(member_id))').eq('member_id', me); fail(error)
      const rows = (data ?? []).filter((r: Row) => r.threads)
      const ids = rows.map((r: Row) => r.threads.id as string)
      const msgs: Message[] = []
      if (ids.length) { const m = await sb.from('messages').select('*').in('thread_id', ids).order('id', { ascending: false }).limit(400); fail(m.error); msgs.push(...(m.data ?? []).map(toMessage)) }
      const others = rows.map((r: Row) => r.threads.kind === 'group' ? null : (r.threads.thread_members as Row[]).map((x) => x.member_id as string).find((x) => x !== me) ?? null)
      const names = await members(others.filter((x: string | null): x is string => !!x))
      const out: ThreadSummary[] = rows.map((r: Row, i: number) => {
        const th = r.threads; const mine = msgs.filter((m) => m.threadId === th.id); const seen = t(r.last_read_at)
        const thread: Thread = { id: th.id, kind: th.kind, title: th.title, memberIds: (th.thread_members as Row[]).map((x) => x.member_id), ref: th.ref ?? null, createdAt: t(th.created_at) }
        return { thread, title: th.kind === 'group' ? th.title : (others[i] ? names.get(others[i]!)?.nickname ?? '?' : '?'), otherId: others[i], last: mine[0] ?? null, unread: mine.filter((m) => m.senderId !== me && m.createdAt > seen).length, memberCount: thread.memberIds.length }
      })
      return out.sort((a, b) => (b.last?.createdAt ?? b.thread.createdAt) - (a.last?.createdAt ?? a.thread.createdAt))
    },
    async conversation(threadId): Promise<ConversationData | null> {
      const th = await sb.from('threads').select('*, thread_members(member_id, last_read_at)').eq('id', threadId).maybeSingle(); fail(th.error)
      if (!th.data) return null
      const me = await uid(); const ids = (th.data.thread_members as Row[]).map((x) => x.member_id as string)
      if (!ids.includes(me)) return null
      const ms = await sb.from('messages').select('*').eq('thread_id', threadId).order('id', { ascending: false }).limit(500); fail(ms.error)
      const map = await members(ids)
      return { thread: { id: th.data.id, kind: th.data.kind, title: th.data.title, memberIds: ids, ref: th.data.ref ?? null, createdAt: t(th.data.created_at), createdBy: th.data.created_by ?? null }, members: [...map.values()], messages: (ms.data ?? []).map(toMessage).reverse(), reads: Object.fromEntries((th.data.thread_members as Row[]).map((x) => [x.member_id as string, t(x.last_read_at)])) }
    },
    async kickMember(threadId, memberId) { const { error } = await sb.rpc('kick_member', { t: threadId, who: memberId }); fail(error); bump() },
    async inviteToRoom(threadId, memberId) { const { error } = await sb.rpc('invite_to_room', { t: threadId, who: memberId }); fail(error); bump() },
    async send(threadId, text) {
      if (!text.trim()) throw new RepoError('empty')
      const row = await mutate(async () => sb.from('messages').insert({ thread_id: threadId, body: text.trim(), lang: detectLang(text, await myLang()) }).select('id').single())
      void notifyPush(row)
    },
    async sendRich(threadId, input) {
      const text = (input.text ?? '').trim(); if (input.kind === 'text' && !text) throw new RepoError('empty')
      const row = await mutate(async () => sb.from('messages').insert({ thread_id: threadId, body: text, lang: detectLang(text, await myLang()), kind: input.kind, reply_to: input.replyTo ? Number(input.replyTo) : null, meta: input.kind === 'appointment' ? { ...input.meta, state: 'pending' } : input.meta ?? {} }).select('id').single())
      void notifyPush(row)
    },
    async editMessage(messageId, text) { const { error } = await sb.rpc('edit_message', { m: Number(messageId), b: text, l: detectLang(text, await myLang()) }); fail(error); bump() },
    async deleteMessage(messageId) {
      // 첨부 메시지를 지우면 비공개 저장소의 파일도 지운다(경로는 삭제 전에 읽음 — DB 삭제가 meta를 비움). 내 파일만 지울 수 있음(저장소 정책).
      const { data: row } = await sb.from('messages').select('meta').eq('id', Number(messageId)).maybeSingle()
      const { error } = await sb.rpc('delete_message', { m: Number(messageId) }); fail(error)
      const path = (row?.meta as { path?: unknown } | null)?.path
      if (typeof path === 'string' && path) await sb.storage.from('chat-media').remove([path])
      bump()
    },
    async respondAppointment(messageId, answer) { const { error } = await sb.rpc('respond_appointment', { m: Number(messageId), answer }); fail(error); bump() },
    async uploadChatFile(threadId, file, name) {
      const me = await uid(); const ext = (/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1] ?? 'bin').toLowerCase()
      const path = `${threadId}/${me}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
      const up = await sb.storage.from('chat-media').upload(path, file, { contentType: file.type || undefined }); fail(up.error as any)
      return { path, name: name.slice(0, 100), size: file.size, mime: file.type }
    },
    async attachmentUrl(path) { const { data, error } = await sb.storage.from('chat-media').createSignedUrl(path, 300); fail(error as any); return data!.signedUrl },
    async markRead(threadId) { const me = await uid(); await sb.from('thread_members').update({ last_read_at: new Date().toISOString() }).eq('thread_id', threadId).eq('member_id', me) },

    async friends(): Promise<FriendEntry[]> {
      const me = await uid()
      const { data, error } = await sb.from('friends').select('*').or(`a_id.eq.${me},b_id.eq.${me}`); fail(error)
      const rows = data ?? []; const map = await members(rows.map((r: Row) => (r.a_id === me ? r.b_id : r.a_id)))
      return rows.flatMap((r: Row) => { const m = map.get(r.a_id === me ? r.b_id : r.a_id); return m ? [{ member: m, status: r.status === 'accepted' ? 'accepted' as const : r.a_id === me ? 'pending-out' as const : 'pending-in' as const }] : [] })
    },
    async friendStatus(otherId): Promise<FriendStatus> {
      const me = await uid()
      const { data, error } = await sb.from('friends').select('*').or(`and(a_id.eq.${me},b_id.eq.${otherId}),and(a_id.eq.${otherId},b_id.eq.${me})`).maybeSingle(); fail(error)
      return !data ? 'none' : data.status === 'accepted' ? 'accepted' : data.a_id === me ? 'pending-out' : 'pending-in'
    },
    async requestFriend(otherId) { await mutate(async () => sb.from('friends').insert({ a_id: await uid(), b_id: otherId })) },
    async acceptFriend(otherId) { const me = await uid(); await mutate(() => sb.from('friends').update({ status: 'accepted' }).eq('a_id', otherId).eq('b_id', me)) },
    async removeFriend(otherId) { const me = await uid(); await mutate(() => sb.from('friends').delete().or(`and(a_id.eq.${me},b_id.eq.${otherId}),and(a_id.eq.${otherId},b_id.eq.${me})`)) },
    async block(otherId) { await mutate(async () => sb.from('blocks').insert({ blocker_id: await uid(), blocked_id: otherId })) },
    async unblock(otherId) { const me = await uid(); await mutate(() => sb.from('blocks').delete().eq('blocker_id', me).eq('blocked_id', otherId)) },
    async blocked() { const { data, error } = await sb.from('blocks').select('blocked_id'); fail(error); return [...(await members((data ?? []).map((r: Row) => r.blocked_id))).values()] },
    async report(kind, targetId, reason) { if (!reason.trim()) throw new RepoError('empty'); await mutate(async () => sb.from('reports').insert({ reporter_id: await uid(), target_kind: kind, target_id: targetId, reason: reason.trim() })) },

    async createListing(i) {
      if (!i.title.trim()) throw new RepoError('empty')
      const { data, error } = await sb.from('listings').insert({ owner_id: await uid(), kind: i.kind, title: i.title.trim(), description: i.desc.trim(), price: i.price.trim(), city: i.city.trim(), country: i.country ?? '', attrs: i.attrs ?? {}, image_url: i.imageUrl ?? null, address: (i.address ?? '').trim(), lat: i.lat ?? null, lng: i.lng ?? null, ...(i.expiresAt ? { expires_at: new Date(i.expiresAt).toISOString() } : {}), ...(i.alwaysOpen && !i.expiresAt ? { always_open: true } : {}) }).select().single()
      fail(error); bump(); return toListing(data!)
    },
    async listings(q: ListingQuery = {}) {
      const base = () => {
        const from = (q.page ?? 0) * LISTING_PAGE
        let query = sb.from('listings').select('*').eq('hidden', false).order('created_at', { ascending: false }).range(from, from + LISTING_PAGE - 1)
        if (q.kinds?.length) query = query.in('kind', q.kinds)
        if (q.city) query = query.eq('city', q.city) // 지역은 서버에서 거른다(받은 100건 안에서만 거르면 공고가 많을 때 지역 공고가 빠짐)
        if (q.ownerId) query = query.eq('owner_id', q.ownerId)
        if (q.country) query = query.or(`country.eq.${clean(q.country)},country.eq.`)
        for (const w of tokens(q.query ?? '')) query = query.ilike('search_text', `%${w}%`) // 낱말마다 AND(성조 무시: DB search_text)
        return query
      }
      // 최신 100건 + 같은 조건의 채용 대상 우선 공고(베트남인·외국인 채용, 베트남어 능력, 비자가 원문에 적힌 것) 100건 — 공고가 많아도 우선 공고가 최신 100건 밖으로 밀려 안 보이는 일이 없게. 순서는 화면(rankByEligibility)이 정한다.
      const [{ data, error }, pri] = await Promise.all([base(), q.ownerId || (q.page ?? 0) > 0 ? Promise.resolve({ data: [], error: null }) : base().or('attrs->eligibility->>level.in.(vietnamese,foreigner),attrs->eligibility->>lang_vi.eq.true,attrs->>visa.not.is.null')])
      fail(error); fail(pri.error)
      const seen = new Set<string>(); const all = [...(data ?? []), ...(pri.data ?? [])].filter((r) => !seen.has(r.id) && !!seen.add(r.id)).map(toListing)
      return q.ownerId ? all : all.filter((l) => !isExpired(l)) // 내 글 조회는 만료된 것도(갱신하려고), 그 밖에는 만료 제외
    },
    async listing(id) { const { data, error } = await sb.from('listings').select('*').eq('id', id).maybeSingle(); fail(error); return data ? toListing(data) : null },
    async hideListing(id) { await mutate(() => sb.from('listings').update({ hidden: true }).eq('id', id)) },
    async setRecruitPeriod(id, p) { await mutate(() => sb.from('listings').update({ expires_at: p.expiresAt === null ? null : new Date(p.expiresAt).toISOString(), always_open: p.expiresAt === null && p.alwaysOpen }).eq('id', id)) },
    async apply(listingId, message = '') {
      const { data, error } = await sb.rpc('apply_listing', { l: listingId, msg: message.trim() })
      if (error?.code === 'PGRST202') throw new RepoError('unsupported', 'apply_listing')
      fail(error); bump(); return String(data)
    },
    async myApplications() { const { data, error } = await sb.from('listing_applications').select('*').eq('applicant_id', await uid()).order('created_at', { ascending: false }).limit(200); fail(error); return (data ?? []).map(toApplication) },
    async receivedApplications() { const { data, error } = await sb.from('listing_applications').select('*').eq('owner_id', await uid()).order('created_at', { ascending: false }).limit(500); fail(error); return (data ?? []).map(toApplication) },
    async setApplicationStatus(id, status) { await rpc('set_application_status', { a: id, s: status }) },

    // 질문/답변: 읽기·쓰기 모두 DB 함수로만(표 직접 권한 없음)
    async questions(q = {}) { const { data, error } = await sb.rpc('qna_list', { p_topic: q.topic ?? null, p_q: q.query ?? '', p_open: !!q.open, p_page: q.page ?? 1, per_page: q.perPage ?? 10 }); fail(error); return { total: Number(data?.total ?? 0), rows: (data?.rows ?? []).map(toQuestionRow) } },
    async question(id) { if (!/^[0-9a-f-]{36}$/.test(id)) return null; const { data, error } = await sb.rpc('qna_get', { q: id }); fail(error); return data ? toQuestion(data) : null },
    async askQuestion(q) { const { data, error } = await sb.rpc('qna_ask', { p_topic: q.topic, p_title: q.title.trim(), p_body: q.body.trim(), p_image: q.imageUrl ?? null, p_lang: detectLang(`${q.title} ${q.body}`, await myLang()) }); fail(error); bump(); return String(data) },
    async answerQuestion(id, body) { const { error } = await sb.rpc('qna_answer', { q: id, p_body: body.trim(), p_lang: detectLang(body, await myLang()) }); fail(error); bump() },
    async pickAnswer(id) { const { error } = await sb.rpc('qna_pick', { a: id }); fail(error); bump() },
    async toggleHelpful(id) { const { error } = await sb.rpc('qna_helpful', { a: id }); fail(error); bump() },
    async removeQna(id) { const { error } = await sb.rpc('qna_remove', { x: id }); fail(error); bump() },
    async translateQna(ids, to, full) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token; const texts: Record<string, string> = {}
      for (let i = 0; i < 6; i++) { // 긴 글은 서버가 나눠서 번역한다(more)
        const r = await fetch('/api/listing-texts', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ qna: true, full, ids, to }) }).catch(() => null)
        const j = r?.ok ? await r.json().catch(() => null) : null; if (!j || typeof j.texts !== 'object' || !j.texts) break
        for (const [k, v] of Object.entries(j.texts as Record<string, unknown>)) if (typeof v === 'string') texts[k] = v
        if (!j.more) break
      }
      return texts
    },
    async favoriteIds() { const { data, error } = await sb.from('favorites').select('ref'); fail(error); return (data ?? []).map((r: Row) => r.ref as string) },
    async toggleFavorite(ref) {
      const me = await uid(); const has = await sb.from('favorites').select('ref').eq('member_id', me).eq('ref', ref).maybeSingle(); fail(has.error)
      if (has.data) await mutate(() => sb.from('favorites').delete().eq('member_id', me).eq('ref', ref)); else await mutate(() => sb.from('favorites').insert({ member_id: me, ref }))
    },
    async favoriteListings() {
      const ids = (await repo.favoriteIds()).filter(isListingRef).map(listingIdOf); if (!ids.length) return []
      const { data, error } = await sb.from('listings').select('*').in('id', ids).eq('hidden', false); fail(error); return (data ?? []).map(toListing)
    },
    async notices() { const { data, error } = await sb.from('notices').select('*').order('created_at', { ascending: false }).limit(50); fail(error); return (data ?? []).map(toNotice) },
    async markNoticesRead() { await mutate(async () => sb.from('notices').update({ read: true }).eq('member_id', await uid()).eq('read', false)) },

    async uploadImage(file) {
      file = await shrinkImage(file); const me = await uid(); const path = imagePath(me, file.name)
      const up = await sb.storage.from('media').upload(path, file, { contentType: file.type || undefined }); fail(up.error as any)
      return sb.storage.from('media').getPublicUrl(path).data.publicUrl
    },

    async geocode(address) { const j = await askGeocode({ address }); if (!validCoord(j?.lat, j?.lng)) throw new RepoError('unknown'); return { lat: j.lat, lng: j.lng } },
    async suggestAddress(text) { const j = await askGeocode({ address: text, suggest: true }); return Array.isArray(j?.items) ? j.items : [] },
    async pushKey() {
      const r = await fetch('/api/push').catch(() => null)
      const j = r?.ok ? await r.json().catch(() => null) : null
      return typeof j?.publicKey === 'string' ? j.publicKey : null
    },
    async savePushSubscription(sub) { const { error } = await sb.rpc('save_push_subscription', { ep: sub.endpoint, k: sub.p256dh, a: sub.auth }); fail(error) },
    async deletePushSubscription(endpoint) { const { error } = await sb.from('push_subscriptions').delete().eq('endpoint', endpoint); fail(error) },
    async translate(text, to, messageId) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token // 비회원도 번역(토큰은 있을 때만 보냄)
      const mid = messageId !== undefined && /^\d+$/.test(messageId) ? Number(messageId) : undefined
      const out = await pollWhileBusy(async () => { // 같은 번역이 이미 진행 중(409)이면 AI를 다시 부르지 않고 저장 결과를 받는다
        const r = await fetch('/api/translate', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ text, to, messageId: mid }) }).catch(() => null)
        if (r?.status === 409) return { busy: true, value: '' }
        if (r?.status === 503) throw new RepoError('unsupported', (await r.json().catch(() => null))?.error === 'budget_exhausted' ? 'budget_exhausted' : undefined); if (r?.status === 401) throw new RepoError('not_signed_in') // 월 번역 한도(공고 번역과 공유)
        const j = r?.ok ? await r.json().catch(() => null) : null; if (typeof j?.text !== 'string') throw new RepoError('unknown'); return { busy: false, value: j.text as string }
      })
      if (out !== undefined) return out
      throw new RepoError('unknown')
    },

    async translateListing(listingId, to) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token // 비회원도 번역(토큰은 있을 때만 보냄)
      const out = await pollWhileBusy(async () => { // 같은 공고 번역이 진행 중(409)이면 AI를 다시 부르지 않고 저장 결과를 기다린다
        const r = await fetch('/api/listing-translate', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ listingId, to }) }).catch(() => null)
        if (r?.status === 409) return { busy: true, value: null }
        if (r?.status === 429) throw new RepoError('rate_limited')
        if (r?.status === 503) throw new RepoError('unsupported', (await r.json().catch(() => null))?.error === 'budget_exhausted' ? 'budget_exhausted' : undefined); if (r?.status === 401) throw new RepoError('not_signed_in'); if (r?.status === 404) throw new RepoError('not_found')
        const j = r?.ok ? await r.json().catch(() => null) : null; if (typeof j?.title !== 'string' || typeof j?.desc !== 'string') throw new RepoError('unknown')
        return { busy: false, value: { title: j.title as string, desc: j.desc as string } }
      })
      if (out) return out
      throw new RepoError('unknown')
    },
    async translateListingTitles(ids, to) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token // 비회원도(토큰은 있을 때만)
      const r = await fetch('/api/listing-texts', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ ids, to }) }).catch(() => null)
      if (r?.status === 429) throw new RepoError('rate_limited')
      const j = r?.ok ? await r.json().catch(() => null) : null
      return j && typeof j.texts === 'object' && j.texts ? Object.fromEntries(Object.entries(j.texts as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
    },
    async searchIntent(q, schema) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token // 비회원도 쓴다(토큰은 있을 때만 보냄)
      const out = await pollWhileBusy(async () => { // 같은 검색어를 누가 묻는 중(409)이면 AI를 다시 부르지 않고 저장 결과를 기다린다
        const r = await fetch('/api/search-intent', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ q, schema }) }).catch(() => null)
        if (r?.status === 409) return { busy: true, value: null }
        if (r?.status === 429) throw new RepoError('rate_limited')
        if (r?.status === 503) throw new RepoError('unsupported', (await r.json().catch(() => null))?.error === 'budget_exhausted' ? 'budget_exhausted' : undefined)
        const j = r?.ok ? await r.json().catch(() => null) : null; if (!j?.intent || !Array.isArray(j.intent.kinds)) throw new RepoError('unknown')
        return { busy: false, value: j.intent as SearchIntent }
      })
      if (out) return out
      throw new RepoError('unknown')
    },
    async askRoom(listingId, q, lang, history) {
      const { data } = await sb.auth.getSession(); const token = data.session?.access_token // 비회원도 쓴다(토큰은 있을 때만 보냄)
      const r = await fetch('/api/room-ask', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ listingId, q, lang, history: history.slice(-3) }) }).catch(() => null)
      if (r?.status === 429) throw new RepoError('rate_limited')
      if (r?.status === 503) throw new RepoError('unsupported')
      const j = r?.ok ? await r.json().catch(() => null) : null; if (typeof j?.answer !== 'string') throw new RepoError('unknown')
      return { answer: j.answer, message: typeof j.message === 'string' ? j.message : '' }
    },
    async exchangeRates(): Promise<ExchangeRate[]> {
      const { data, error } = await sb.from('exchange_rates').select('*')
      if (error) { if (error.code === '42P01' || error.code === 'PGRST205') return []; fail(error) } // 환율 표가 아직 없으면 환산 없이 원래 급여만
      return (data ?? []).map((r: Row) => ({ currency: r.currency, vndPerUnit: Number(r.vnd_per_unit), source: r.source ?? '', updatedAt: t(r.updated_at) }))
    },

    async adminReports(): Promise<ReportRow[]> {
      const { data, error } = await sb.from('reports').select('*').order('created_at', { ascending: false }).limit(100); fail(error)
      return (data ?? []).map((r: Row) => ({ id: r.id, reporterId: r.reporter_id, targetKind: r.target_kind, targetId: r.target_id, reason: r.reason, status: r.status, createdAt: t(r.created_at) }))
    },
    async adminResolveReport(id) { await mutate(() => sb.from('reports').update({ status: 'resolved' }).eq('id', id)) },
    // 숨김·휴지통 포함 최근 1000건(관리자 검수용, 이유별로 화면에서 거른다)
    async adminListings(q) {
      const d = await rpcData<{ total: number; rows: Row[] }>('admin_listings', { p_status: q.status ?? '', p_reason: q.reason ?? '', p_source: q.source ?? '', p_q: q.q ?? '', p_limit: q.limit, p_offset: q.offset })
      return { total: Number(d?.total ?? 0), rows: (d?.rows ?? []).map(toListing) }
    },
    async adminListingStats() {
      const d = await rpcData<Row>('admin_listing_stats', {})
      return { public: d.public ?? 0, hidden: d.hidden ?? 0, trash: d.trash ?? 0, today: d.today ?? 0, openReports: d.open_reports ?? 0, reasons: (Object.entries(d.reasons ?? {}) as [string, number][]).sort((a, b) => b[1] - a[1]), runs: d.sources ?? [] }
    },
    async adminBulkListings(ids, action, reason = '') { const n = await rpcData<number>('staff_bulk_listings', { p_ids: ids, p_action: action, p_reason: reason }); bump(); return Number(n ?? 0) },
    async adminActionLog(limit, offset) {
      const d = await rpcData<{ total: number; rows: Row[] }>('admin_action_log', { p_limit: limit, p_offset: offset })
      return { total: Number(d?.total ?? 0), rows: (d?.rows ?? []).map((x) => ({ id: String(x.id), at: t(x.at), action: x.action, actorId: x.actor_id ?? '', actor: x.actor ?? '', listingId: x.listing_id ?? null, listingTitle: x.listing_title ?? null, target: x.target ?? null, before: x.detail?.before ?? {}, after: x.detail?.after ?? {}, detail: x.detail ?? {} })) }
    },
    // 바뀐 칸만 보낸다. version(읽은 updated_at)이 있으면 그사이 남이 고친 줄은 고치지 않고(0줄) conflict 로 알린다.
    async adminEditListing(id, p, version) {
      const row: Row = {}; if (p.title !== undefined) row.title = p.title.trim(); if (p.desc !== undefined) row.description = p.desc.trim(); if (p.price !== undefined) row.price = p.price.trim(); if (p.city !== undefined) row.city = p.city.trim(); if (p.address !== undefined) row.address = p.address.trim()
      if (!Object.keys(row).length) return
      const done = await mutate(() => { let u = sb.from('listings').update(row).eq('id', id); if (version) u = u.eq('updated_at', version); return u.select('id') })
      if (!done || (done as unknown[]).length === 0) throw new RepoError(version ? 'conflict' : 'not_found')
    },
    async adminTrashListing(id, reason) { await rpc('staff_trash_listing', { p_listing: id, p_reason: reason }) },
    async adminRestoreListing(id) { await rpc('staff_restore_listing', { p_listing: id }) },
    async adminMembers() {
      const { data, error } = await sb.from('profiles').select(PROFILE_COLS).order('created_at', { ascending: false }).limit(200); fail(error)
      return withSuspensions((data ?? []).map(toMember))
    },
    async adminSetRole(id, role) { await rpc('admin_set_role', { target: id, new_role: role }) },
    async adminSuspend(id, until, reason = '') { await rpc('admin_suspend', { target: id, p_until: until === null ? null : new Date(until).toISOString(), p_reason: reason }) },
    async adminSetHidden(id, hidden) { await mutate(() => sb.from('listings').update({ hidden }).eq('id', id)) },
    async adminHideListing(id) { await mutate(() => sb.from('listings').update({ hidden: true }).eq('id', id)) },
  }
  return repo
}
