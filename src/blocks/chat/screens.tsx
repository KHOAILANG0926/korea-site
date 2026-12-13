import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallPanel from '../../platform/calls/CallPanel'
import { useListingPath } from '../../platform/blocks'
import { readPref, writePref } from '../../platform/data/prefs'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { openChat } from '../../platform/chat/openChat'
import { disablePush, enablePush, pushState, type PushState } from '../../platform/chat/push'
import type { ThreadSummary } from '../../platform/data/repo'
import Gate from '../../platform/ui/Gate'
import Composer from './Composer'
import MessageBubble from './MessageBubble'
import RoomMembers from './RoomMembers'
import ForwardPicker from './ForwardPicker'
import { ONLINE_MS, type Message } from '../../platform/data/types'
import { errorKey } from '../../platform/ui/errorText'
import './chat.css'

const MAX_PINS = 5
const pinKey = (uid: string) => `chat.pins.${uid}`
function loadPins(uid: string): string[] { const v = readPref(pinKey(uid)); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] }

/** PC(넓은 화면)에서는 왼쪽 대화 목록 + 오른쪽 대화, 휴대폰에서는 한 화면씩. */
const WIDE = '(min-width: 900px)'
function useWide() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches)
  useEffect(() => { const q = window.matchMedia?.(WIDE); if (!q) return; const f = () => setWide(q.matches); q.addEventListener?.('change', f); return () => q.removeEventListener?.('change', f) }, [])
  return wide
}
function Split({ activeId, children }: { activeId?: string; children: ReactNode }) {
  return useWide() ? <div className="cm-split" data-testid="chat-split"><aside className="cm-side"><InboxPanel activeId={activeId} /></aside><div className="cm-main">{children}</div></div> : <>{children}</>
}
export function Inbox() {
  const { t } = useI18n(); const wide = useWide()
  return <Gate>{wide ? <Split><p className="muted cm-pick" data-testid="chat-pick">{t('chat.pick')}</p></Split> : <InboxPanel />}</Gate>
}
/** 목록 줄에 보일 마지막 메시지 요약: 글자가 없는 종류(사진·통화 등)도 무엇인지 보인다. */
function lastText(m: Message | null, t: ReturnType<typeof useI18n>['t']): string {
  if (!m) return ''
  if (m.deletedAt) return t('chat.deleted')
  const k = m.kind ?? 'text'
  if (k === 'call') return `${m.meta?.mode === 'video' ? '📹' : '📞'} ${t(m.meta?.mode === 'video' ? 'chat.call.video' : 'chat.call.voice')}`
  const icon = { image: '📷', video: '🎞', voice: '🎤', file: '📎', appointment: '📅' }[k as 'image']
  return icon ? `${icon} ${m.text || (k === 'file' ? String(m.meta?.name ?? t('chat.file')) : '')}`.trim() : m.text.slice(0, 40)
}
function InboxPanel({ activeId }: { activeId?: string }) {
  const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const threads = useAsync((r) => r.threads(), [], { needsLogin: true })
  const friends = useAsync((r) => r.friends(), [], { needsLogin: true })
  const [tab, setTab] = useState<'rooms' | 'friends'>('rooms'); const [kind, setKind] = useState<'' | 'dm' | 'group' | 'job' | 'trade'>('')
  const [q, setQ] = useState('')
  const [pins, setPins] = useState<string[]>(() => (me ? loadPins(me.id) : [])); const [note, setNote] = useState('')
  const [push, setPush] = useState<PushState>('unsupported')
  useEffect(() => { let live = true; void pushState(repo).then((p) => live && setPush(p), () => undefined); return () => { live = false } }, [repo])
  const togglePush = async () => { try { setPush(push === 'on' ? await disablePush(repo) : await enablePush(repo)) } catch { setNote(t('chat.push.failed')) } }
  const all = threads.data ?? []; const needle = q.trim().toLowerCase()
  const shown = all.filter((s) => (!kind || s.thread.kind === kind) && (!needle || s.title.toLowerCase().includes(needle) || (s.last?.text ?? '').toLowerCase().includes(needle)))
  const pinned = pins.map((id) => all.find((s) => s.thread.id === id)).filter((s): s is ThreadSummary => !!s)
  const rest = shown.filter((s) => !pins.includes(s.thread.id))
  const unreadOf = (k: string) => all.filter((s) => !k || s.thread.kind === k).reduce((n, s) => n + s.unread, 0)
  const requests = (friends.data ?? []).filter((f) => f.status === 'pending-in'); const mine = (friends.data ?? []).filter((f) => f.status === 'accepted')
  const togglePin = (id: string) => {
    if (!me) return
    const has = pins.includes(id)
    if (!has && pins.length >= MAX_PINS) { setNote(t('chat.pinMax')); return }
    const next = has ? pins.filter((x) => x !== id) : [...pins, id]; setPins(next); setNote('')
    writePref(pinKey(me.id), next)
  }
  const time = (s: ThreadSummary) => (s.last ? new Date(s.last.createdAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }) : '')
  const row = (s: ThreadSummary, isPin: boolean) => (
    <li key={s.thread.id} data-testid="thread" className={`cm-row cm-${s.thread.kind}${s.thread.id === activeId ? ' cm-active' : ''}`}>
      <Link to={`/chat/${s.thread.id}`} className="cm-link">
        <span className="cm-av" aria-hidden>{s.title.slice(0, 1)}</span>
        <span className="cm-body"><span className="cm-top"><b>{s.title}</b><span className="cm-tag">{t(`chat.kind.${s.thread.kind}` as const)}</span></span><small className="cm-last">{lastText(s.last, t)}</small></span>
        <span className="cm-meta"><small>{time(s)}</small>{s.unread > 0 && <b className="badge" data-testid="thread-unread">{s.unread}</b>}</span>
      </Link>
      <button type="button" className={`cm-pin${isPin ? ' on' : ''}`} aria-label={isPin ? t('chat.unpin') : t('chat.pin')} data-testid="chat-pin" onClick={() => togglePin(s.thread.id)}>{isPin ? '★' : '☆'}</button>
    </li>
  )
  return (
    <>
      <section className="cm">
        <h2>{t('chat.title')}</h2>
        {push !== 'unsupported' && <p className="cm-push"><button type="button" className={`chip${push === 'on' ? ' on' : ''}`} data-testid="chat-push" aria-pressed={push === 'on'} disabled={push === 'denied'} onClick={() => void togglePush()}>🔔 {t(push === 'on' ? 'chat.push.on' : push === 'denied' ? 'chat.push.denied' : 'chat.push.off')}</button></p>}
        <div className="cm-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'rooms'} className={tab === 'rooms' ? 'on' : ''} data-testid="chat-tab-rooms" onClick={() => setTab('rooms')}>{t('chat.tab.rooms')}{unreadOf('') > 0 && <b className="badge"> {unreadOf('')}</b>}</button>
          <button role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'on' : ''} data-testid="chat-tab-friends" onClick={() => setTab('friends')}>{t('chat.tab.friends')}{requests.length > 0 && <b className="badge"> {requests.length}</b>}</button>
        </div>
        {note && <p className="muted" data-testid="chat-note">{note}</p>}
        {tab === 'rooms' ? (
          <>
            {pinned.length > 0 && <div className="cm-pins" data-testid="chat-pins"><small className="muted">{t('chat.pinned')} {pinned.length}/{MAX_PINS}</small><ul className="cm-list">{pinned.map((s) => row(s, true))}</ul></div>}
            <input type="search" className="cm-search" data-testid="chat-search" placeholder={t('chat.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="chips" data-testid="chat-kinds">{(['', 'dm', 'group', 'job', 'trade'] as const).map((k) => (
              <button key={k} type="button" className={`chip${kind === k ? ' on' : ''}`} data-testid={`chat-kind-${k || 'all'}`} onClick={() => setKind(k)}>{k ? t(`chat.kind.${k}` as const) : t('common.all')}{unreadOf(k) > 0 && <b className="badge"> {unreadOf(k)}</b>}</button>
            ))}</div>
            {!threads.loading && shown.length === 0 && <p className="muted">{t('chat.empty')}</p>}
            <ul className="cm-list">{rest.map((s) => row(s, false))}</ul>
          </>
        ) : (
          <div data-testid="chat-friends">
            {requests.length > 0 && <><h3>{t('chat.requests')} {requests.length}</h3><ul className="cm-list">{requests.map((f) => (
              <li key={f.member.id} className="cm-row cm-dm" data-testid="friend-request-row"><span className="cm-link"><span className="cm-av" aria-hidden>{f.member.nickname.slice(0, 1)}</span><span className="cm-body"><b>{f.member.nickname}</b></span></span><button type="button" onClick={() => void repo.acceptFriend(f.member.id)}>{t('me.accept')}</button><button type="button" data-testid="friend-decline" onClick={() => void repo.removeFriend(f.member.id)}>{t('chat.decline')}</button></li>
            ))}</ul></>}
            <h3>{t('chat.myFriends')} {mine.length}</h3>
            {!friends.loading && mine.length === 0 && <p className="muted">{t('chat.noFriends')}</p>}
            <ul className="cm-list">{mine.map((f) => (
              <li key={f.member.id} className="cm-row cm-dm" data-testid="friend-row"><span className="cm-link"><span className="cm-av" aria-hidden>{f.member.nickname.slice(0, 1)}</span><span className="cm-body"><b>{f.member.nickname}</b></span></span><button type="button" onClick={() => void openChat(repo, nav, f.member.id).catch(() => undefined)}>{t('chat.start')}</button></li>
            ))}</ul>
          </div>
        )}
      </section>
    </>
  )
}

export function Conversation() {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const pathOf = useListingPath()
  // 연결 복구: 인터넷이 다시 연결되거나 화면으로 돌아오면 대화를 다시 불러온다(끊긴 동안 놓친 메시지)
  const [resync, setResync] = useState(0)
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') setResync((n) => n + 1) }
    window.addEventListener('online', again); document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again) }
  }, [])
  const conv = useAsync((r) => r.conversation(id), [id, resync], { needsLogin: true })
  const autoKey = `chat.auto.${id}`; const [auto, setAuto] = useState(() => readPref(autoKey) === true)
  const [note, setNote] = useState(''); const [replyTo, setReplyTo] = useState<Message | null>(null); const [fwd, setFwd] = useState<Message | null>(null); const endRef = useRef<HTMLDivElement>(null)
  const count = conv.data?.messages.length ?? 0
  const otherId = conv.data && conv.data.thread.kind !== 'group' ? conv.data.thread.memberIds.find((x) => x !== me?.id) ?? '' : ''
  const refId = conv.data?.thread.ref?.startsWith('listing:') ? conv.data.thread.ref.slice(8) : ''
  const about = useAsync(async (r) => (refId ? r.listing(refId) : null), [refId])
  const fstatus = useAsync(async (r) => (otherId ? r.friendStatus(otherId) : 'none'), [otherId])
  const loaded = !!conv.data
  useEffect(() => { if (loaded) void repo.markRead(id).catch(() => undefined) }, [id, count, repo, loaded]) // 새 메시지가 올 때만 읽음 기록(다시 불러올 때마다 쓰지 않음)
  useEffect(() => { endRef.current?.scrollIntoView?.() }, [count])
  const act = (p: Promise<unknown>) => p.catch((e) => setNote(t(errorKey(e))))
  const presence = (seen: number) => { const ago = Date.now() - seen; if (ago < ONLINE_MS) return `● ${t('chat.online')}`; const m = Math.floor(ago / 60000); return m < 60 ? t('chat.seenMin', { n: m }) : m < 1440 ? t('chat.seenHour', { n: Math.floor(m / 60) }) : t('chat.seenDay', { n: Math.floor(m / 1440) }) }
  return (
    <Gate><Split activeId={id}>
      {conv.loading ? <p className="muted">{t('common.loading')}</p> : !conv.data || !me ? <p className="muted" data-testid="conv-missing">{t('common.notFound')}</p> : (() => {
        const th = conv.data.thread; const direct = th.kind !== 'group'; const other = conv.data.members.find((m) => m.id === otherId)
        const nameOf = (uid: string) => conv.data!.members.find((m) => m.id === uid)?.nickname ?? '?'
        return (
          <section className="conv cm-conv">
            <h2 className={`cm-head cm-${th.kind}`}><span className="cm-av" aria-hidden>{(direct ? other?.nickname ?? '?' : th.title).slice(0, 1)}</span>{direct ? other?.nickname : th.title} <span className="cm-tag">{t(`chat.kind.${th.kind}` as const)}</span>{direct && other && <small className="cm-presence" data-testid="presence"> {presence(other.lastSeen)}</small>}</h2>
            {about.data && <Link className="card" to={pathOf(about.data)} data-testid="chat-about"><small>{t('chat.about')}</small> <b>{about.data.title}</b> <small>{[about.data.price, about.data.city].filter(Boolean).join(' · ')}</small></Link>}
            {direct && (
              <div className="row">
                {fstatus.data === 'none' && <button data-testid="friend-request" onClick={() => act(repo.requestFriend(otherId))}>{t('chat.friendReq')}</button>}
                {fstatus.data === 'accepted' && <span>✓ {t('chat.friend')}</span>}
                {fstatus.data === 'pending-in' && <button onClick={() => act(repo.acceptFriend(otherId))}>{t('me.accept')}</button>}
                <button onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) void act(repo.report('member', otherId, r).then(() => setNote(t('common.reported')))) }}>{t('common.report')}</button>
                <button data-testid="block" onClick={() => void act(repo.block(otherId).then(() => nav('/chat')))}>{t('common.block')}</button>
              </div>
            )}
            {!direct && <RoomMembers thread={th} members={conv.data.members} meId={me.id} act={(p) => void act(p)} onLeave={() => void act(repo.leaveRoom(id).then(() => nav('/plaza')))} />}
            <label className="cm-auto"><input type="checkbox" data-testid="auto-translate" checked={auto} onChange={(e) => { setAuto(e.target.checked); writePref(autoKey, e.target.checked) }} /> {t('chat.autoTranslate')}</label>
            <CallPanel threadId={id} meId={me.id} onRecord={(r) => void repo.sendRich(id, { kind: 'call', meta: { mode: r.mode, result: r.result, seconds: r.seconds } }).catch(() => undefined)} />
            <div className="msgs" data-testid="msgs">{conv.data.messages.map((m, i, all) => {
              const mine = m.senderId === me.id; const day = new Date(m.createdAt).toLocaleDateString(language); const newDay = i === 0 || new Date(all[i - 1].createdAt).toLocaleDateString(language) !== day
              const readers = mine ? conv.data!.members.filter((x) => x.id !== me.id && (conv.data!.reads[x.id] ?? 0) >= m.createdAt).length : 0
              const quoted = m.replyTo ? all.find((x) => x.id === m.replyTo) ?? null : null
              return (
                <div key={m.id} className="cm-item">
                  {newDay && <div className="cm-day" data-testid="msg-day">{day}</div>}
                  <MessageBubble auto={auto && i >= all.length - 20} m={m} mine={mine} author={nameOf(m.senderId)} time={new Date(m.createdAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}
                    readLabel={readers > 0 ? (direct ? t('chat.read') : t('chat.readN', { n: readers })) : ''} quoted={quoted} quotedAuthor={quoted ? nameOf(quoted.senderId) : ''}
                    onReply={() => setReplyTo(m)} onForward={() => setFwd(m)} onEdit={(txt) => void act(repo.editMessage(m.id, txt))} onDelete={() => void act(repo.deleteMessage(m.id))} onRespond={(a) => void act(repo.respondAppointment(m.id, a))} />
                </div>
              )
            })}<div ref={endRef} /></div>
            {fwd && <ForwardPicker fromId={id} onCancel={() => setFwd(null)} onSend={(to) => { const text = fwd.text; setFwd(null); void act(repo.sendRich(to, { kind: 'text', text }).then(() => setNote(t('chat.forwarded')))) }} />}
            {note && <p className="muted" data-testid="chat-note">{note}</p>}
<Composer replyTo={replyTo} replyAuthor={replyTo ? nameOf(replyTo.senderId) : ''} onCancelReply={() => setReplyTo(null)} onNote={setNote}
              onText={async (v) => { try { await repo.sendRich(id, { kind: 'text', text: v, replyTo: replyTo?.id ?? null }); setReplyTo(null); setNote('') } catch (e) { setNote(t(errorKey(e))); throw e } }}
              onRich={async (o) => { try { await repo.sendRich(id, { ...o, replyTo: replyTo?.id ?? null }); setReplyTo(null); setNote('') } catch (e) { setNote(t(errorKey(e))); throw e } }}
              upload={(f, name) => repo.uploadChatFile(id, f, name)} />
          </section>
        )
      })()}
    </Split></Gate>
  )
}
