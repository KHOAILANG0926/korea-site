import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallPanel from '../../platform/calls/CallPanel'
import { useListingPath } from '../../platform/blocks'
import { readPref, writePref } from '../../platform/data/prefs'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import { LANGS, useI18n } from '../../platform/i18n'
import { openChat } from '../../platform/chat/openChat'
import { disablePush, enablePush, pushState, type PushState } from '../../platform/chat/push'
import type { ThreadSummary } from '../../platform/data/repo'
import Gate from '../../platform/ui/Gate'
import { Icon } from '../../platform/ui/icons'
import Composer from './Composer'
import MessageBubble from './MessageBubble'
import RoomMembers from './RoomMembers'
import ForwardPicker from './ForwardPicker'
import { ONLINE_MS, PLAZA_ROOM, type Message, type ThreadKind } from '../../platform/data/types'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { roomPay } from '../../platform/listings/roomInfo'
import { errorKey } from '../../platform/ui/errorText'
import './chat.css'

// 화면 틀은 확정 시안 v2(B07 국경 없는 관계·생활 메신저)를 따른다: 남색 허브 머리 + 고정 카드, 유형별 썸네일 방 카드, 흰 머리 대화방 + AI 번역 줄.
const MAX_PINS = 5
const pinKey = (uid: string) => `chat.pins.${uid}`
const PIN_EVENT = 'chat-pins'
function loadPins(uid: string): string[] { const v = readPref(pinKey(uid)); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] }
/** 상단 고정(최대 5개): 목록과 대화방 머리의 별이 같은 값을 본다(한쪽에서 바꾸면 다른 쪽도 바로 바뀜). */
function usePins(uid: string | undefined) {
  const [pins, setPins] = useState<string[]>(() => (uid ? loadPins(uid) : []))
  useEffect(() => { if (!uid) return; const f = () => setPins(loadPins(uid)); f(); window.addEventListener(PIN_EVENT, f); return () => window.removeEventListener(PIN_EVENT, f) }, [uid])
  /** 바꾸면 '' , 5개가 넘으면 false */
  const toggle = (id: string): boolean => {
    if (!uid) return false
    const cur = loadPins(uid); const has = cur.includes(id)
    if (!has && cur.length >= MAX_PINS) return false
    writePref(pinKey(uid), has ? cur.filter((x) => x !== id) : [...cur, id]); window.dispatchEvent(new Event(PIN_EVENT)); return true
  }
  return { pins, toggle }
}

/** PC(넓은 화면)에서는 왼쪽 허브 + 오른쪽 대화, 휴대폰에서는 한 화면씩. */
const WIDE = '(min-width: 900px)'
function useWide() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches)
  useEffect(() => { const q = window.matchMedia?.(WIDE); if (!q) return; const f = () => setWide(q.matches); q.addEventListener?.('change', f); return () => q.removeEventListener?.('change', f) }, [])
  return wide
}
function Split({ activeId, children }: { activeId?: string; children: ReactNode }) {
  return useWide() ? <div className="cx-split" data-testid="chat-split"><aside className="cm-side"><InboxPanel activeId={activeId} /></aside><div className="cx-main">{children}</div></div> : <div className="cx-app">{children}</div>
}
export function Inbox() {
  const { t } = useI18n(); const wide = useWide()
  return <Gate>{wide ? <Split><p className="cx-pick" data-testid="chat-pick">{t('chat.pick')}</p></Split> : <div className="cx-app"><InboxPanel /></div>}</Gate>
}

/** 유형별 썸네일(0.5초 구분): 채용 = 남색 네모+가방, 거래·생활 = 갈색 네모+집, 광장 모임 = 보라 네모+사람들, 개인 = 파란 동그라미+이름. */
function Av({ kind, name, count, online, badge = true, size = 44 }: { kind: ThreadKind; name: string; count?: number; online?: boolean; badge?: boolean; size?: number }) {
  const { t } = useI18n(); const ic = Math.round(size * 0.45)
  const label = kind === 'group' ? t('chat.peopleN', { n: count ?? 0 }) : t(`chat.kind.${kind}` as const)
  if (kind === 'dm') return <span className="cx-av round" style={{ width: size, height: size }} aria-hidden><b>{name.slice(0, 2)}</b>{online && <i className="cx-dot" />}</span>
  return <span className={`cx-av sq ${kind}`} style={{ width: size, height: size }} aria-hidden>{kind === 'job' ? Icon.briefcase({ size: ic }) : kind === 'trade' ? Icon.home({ size: ic }) : Icon.users({ size: ic })}{badge && <em>{label}</em>}</span>
}
/** 목록 줄에 보일 마지막 메시지 요약: 글자가 없는 종류(사진·통화 등)도 무엇인지 보인다. */
function lastText(m: Message | null, t: ReturnType<typeof useI18n>['t']): string {
  if (!m) return ''
  if (m.deletedAt) return t('chat.deleted')
  const k = m.kind ?? 'text'
  if (k === 'call') return `${m.meta?.mode === 'video' ? '📹' : '📞'} ${t(m.meta?.mode === 'video' ? 'chat.call.video' : 'chat.call.voice')}`
  const icon = { image: '📷', video: '🎞', voice: '🎤', file: '📎', appointment: '📅' }[k as 'image']
  return icon ? `${icon} ${m.text || (k === 'file' ? String(m.meta?.name ?? t('chat.file')) : '')}`.trim() : m.text.slice(0, 60)
}
function InboxPanel({ activeId }: { activeId?: string }) {
  const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const threads = useAsync((r) => r.threads(), [], { needsLogin: true })
  const friends = useAsync((r) => r.friends(), [], { needsLogin: true })
  const [tab, setTab] = useState<'rooms' | 'friends'>('rooms'); const [kind, setKind] = useState<'' | ThreadKind>('')
  const [q, setQ] = useState(''); const [searching, setSearching] = useState(false)
  const { pins, toggle } = usePins(me?.id); const [note, setNote] = useState('')
  const [push, setPush] = useState<PushState>('unsupported')
  useEffect(() => { let live = true; void pushState(repo).then((p) => live && setPush(p), () => undefined); return () => { live = false } }, [repo])
  const togglePush = async () => { try { setPush(push === 'on' ? await disablePush(repo) : await enablePush(repo)) } catch { setNote(t('chat.push.failed')) } }
  const all = (threads.data ?? []).map((s) => (s.thread.id === PLAZA_ROOM ? { ...s, title: t('plaza.common') } : s)); const needle = q.trim().toLowerCase()
  const shown = all.filter((s) => (!kind || s.thread.kind === kind) && (!needle || s.title.toLowerCase().includes(needle) || (s.last?.text ?? '').toLowerCase().includes(needle)))
  const pinned = pins.map((id) => all.find((s) => s.thread.id === id)).filter((s): s is ThreadSummary => !!s)
  const total = all.reduce((n, s) => n + s.unread, 0)
  const requests = (friends.data ?? []).filter((f) => f.status === 'pending-in'); const mine = (friends.data ?? []).filter((f) => f.status === 'accepted')
  const pin = (id: string) => setNote(toggle(id) ? '' : t('chat.pinMax'))
  const time = (s: ThreadSummary) => (s.last ? new Date(s.last.createdAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }) : '')
  const title = (s: ThreadSummary) => (s.thread.kind === 'group' ? `${s.title} (${t('chat.peopleN', { n: s.memberCount })})` : s.title)
  return (
    <section className="cx-hub">
      <header className="cx-hubhead">
        <div className="cx-hubrow">
          <div className="cx-hubtitle"><h1>{t('chat.hub')}</h1>{total > 0 && <span className="cx-count">{total}</span>}</div>
          <span className="cx-hubbtns">
          {push !== 'unsupported' && <button type="button" className={`cx-round${push === 'on' ? ' on' : ''}`} data-testid="chat-push" aria-pressed={push === 'on'} disabled={push === 'denied'} aria-label={t(push === 'on' ? 'chat.push.on' : push === 'denied' ? 'chat.push.denied' : 'chat.push.off')} title={t(push === 'on' ? 'chat.push.on' : push === 'denied' ? 'chat.push.denied' : 'chat.push.off')} onClick={() => void togglePush()}>{Icon.bell({ size: 16 })}</button>}
          <button type="button" className="cx-round" aria-label={t('chat.search')} aria-expanded={searching} data-testid="chat-search-toggle" onClick={() => setSearching((v) => !v)}>{Icon.search({ size: 16 })}</button>
          </span>
        </div>
        {searching && <div className="cx-searchbox">{Icon.search({ size: 14 })}<input type="search" autoFocus data-testid="chat-search" placeholder={t('chat.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>}
        {pinned.length > 0 ? (
          <div className="cx-pins" data-testid="chat-pins">
            <div className="cx-pinhead"><span>{Icon.star({ size: 13 })} {t('chat.pinHint')} ({pinned.length}/{MAX_PINS})</span><small>{t('chat.pinSwipe')}</small></div>
            <div className="cx-pinscroll">{pinned.map((s) => (
              <div key={s.thread.id} className="cx-pincard" data-testid="pin-card">
                <div className="cx-pintop"><span className={`cx-pintag ${s.thread.kind}`}>{t(`chat.kind.${s.thread.kind}` as const)}</span><span>{s.unread > 0 && <i className="cx-pindot" />}<button type="button" aria-label={t('chat.unpin')} data-testid="pin-remove" onClick={() => pin(s.thread.id)}>×</button></span></div>
                <Link to={`/chat/${s.thread.id}`}><b>{title(s)}</b><small>{lastText(s.last, t) || ' '}</small></Link>
              </div>
            ))}</div>
          </div>
        ) : <p className="cx-nopins">{t('chat.noPins')}</p>}
      </header>
      <div className="cx-tabsbar">
        <div className="cx-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'rooms'} className={tab === 'rooms' ? 'on' : ''} data-testid="chat-tab-rooms" onClick={() => setTab('rooms')}>{t('chat.tab.rooms')}<small>{all.length}</small></button>
          <button role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'on' : ''} data-testid="chat-tab-friends" onClick={() => setTab('friends')}>{t('chat.tab.friends')}{requests.length > 0 ? <b className="cx-req">{requests.length}</b> : <small>{mine.length}</small>}</button>
        </div>
        <div className="cx-hint">
          <span>{t(tab === 'rooms' ? 'chat.roomsHint' : 'chat.friendsHint')}</span>
          {tab === 'rooms' && <span className="cx-kinds" data-testid="chat-kinds">{(['', 'job', 'trade', 'group', 'dm'] as const).map((k) => (
            <button key={k} type="button" className={kind === k ? 'on' : ''} data-testid={`chat-kind-${k || 'all'}`} onClick={() => setKind(k)}>{k ? t(`chat.kind.${k}` as const) : t('common.all')}</button>
          ))}</span>}
        </div>
      </div>
      {note && <p className="cx-note" data-testid="chat-note">{note}</p>}
      {tab === 'rooms' ? (
        <ul className="cx-list">
          {!threads.loading && shown.length === 0 && <li className="cx-empty">{t('chat.empty')}</li>}
          {shown.map((s) => { const on = pins.includes(s.thread.id); return (
            <li key={s.thread.id} data-testid="thread" className={`cx-roomcard${s.thread.id === activeId ? ' cm-active' : ''}`}>
              <Link to={`/chat/${s.thread.id}`} className="cx-roomlink">
                <Av kind={s.thread.kind} name={s.title} count={s.memberCount} />
                <span className="cx-roombody">
                  <span className="cx-roomtop">{s.thread.kind !== 'dm' && <span className={`cx-tag ${s.thread.kind}`}>[{t(`chat.kind.${s.thread.kind}` as const)}]</span>}<b>{title(s)}</b><small>{time(s)}</small></span>
                  <span className="cx-roombot"><span className={s.unread > 0 ? 'cx-last new' : 'cx-last'}>{lastText(s.last, t)}</span>{s.unread > 0 && <b className="cx-unread" data-testid="thread-unread">{s.unread}</b>}</span>
                </span>
              </Link>
              <button type="button" className={`cx-star${on ? ' on' : ''}`} aria-label={on ? t('chat.unpin') : t('chat.pin')} aria-pressed={on} data-testid="chat-pin" onClick={() => pin(s.thread.id)}>{Icon.star({ size: 14 })}</button>
            </li>
          ) })}
        </ul>
      ) : (
        <div className="cx-list cx-friends" data-testid="chat-friends">
          <p className="cx-safe">{t('chat.safe')}</p>
          <h3>{t('chat.requests')} <span>({requests.length})</span></h3>
          {requests.map((f) => (
            <div key={f.member.id} className="cx-fcard" data-testid="friend-request-row">
              <div className="cx-fhead"><Av kind="dm" name={f.member.nickname} size={40} /><b>{f.member.nickname}</b><span className="cx-langtag">{f.member.language.toUpperCase()}</span></div>
              <div className="cx-fbtns"><button type="button" className="cx-btn" onClick={() => void repo.acceptFriend(f.member.id)}>{t('me.accept')}</button><button type="button" className="cx-btn ghost" data-testid="friend-decline" onClick={() => void repo.removeFriend(f.member.id)}>{t('chat.decline')}</button></div>
            </div>
          ))}
          <h3>{t('chat.myFriends')} <span>({mine.length})</span></h3>
          {!friends.loading && mine.length === 0 && <p className="cx-empty">{t('chat.noFriends')}</p>}
          {mine.map((f) => (
            <div key={f.member.id} className="cx-fcard row1" data-testid="friend-row">
              <div className="cx-fhead"><Av kind="dm" name={f.member.nickname} size={40} online={Date.now() - f.member.lastSeen < ONLINE_MS} /><b>{f.member.nickname}</b><span className="cx-langtag blue">{f.member.language.toUpperCase()}</span></div>
              <button type="button" className="cx-btn dark" onClick={() => void openChat(repo, nav, f.member.id).catch(() => undefined)}>{t('chat.start')}</button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function Conversation() {
  const { id = '' } = useParams(); const { t, language, setLanguage } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const pathOf = useListingPath(); const wide = useWide()
  // 연결 복구: 인터넷이 다시 연결되거나 화면으로 돌아오면 대화를 다시 불러온다(끊긴 동안 놓친 메시지)
  const [resync, setResync] = useState(0)
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') setResync((n) => n + 1) }
    window.addEventListener('online', again); document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again) }
  }, [])
  const conv = useAsync((r) => r.conversation(id), [id, resync], { needsLogin: true })
  const autoKey = `chat.auto.${id}`; const [auto, setAuto] = useState(() => readPref(autoKey) === true)
  useEffect(() => { setAuto(readPref(autoKey) === true) }, [autoKey])
  const { pins, toggle } = usePins(me?.id); const [aptOpen, setAptOpen] = useState(false)
  const [note, setNote] = useState(''); const [replyTo, setReplyTo] = useState<Message | null>(null); const [fwd, setFwd] = useState<Message | null>(null); const endRef = useRef<HTMLDivElement>(null)
  const count = conv.data?.messages.length ?? 0
  const otherId = conv.data && conv.data.thread.kind !== 'group' ? conv.data.thread.memberIds.find((x) => x !== me?.id) ?? '' : ''
  const refId = conv.data?.thread.ref?.startsWith('listing:') ? conv.data.thread.ref.slice(8) : ''
  const about = useAsync(async (r) => (refId ? r.listing(refId) : null), [refId]); const tx = useJobTitles(about.data ? [about.data] : [])
  const fstatus = useAsync(async (r) => (otherId ? r.friendStatus(otherId) : 'none'), [otherId])
  const loaded = !!conv.data
  useEffect(() => { if (loaded) void repo.markRead(id).catch(() => undefined) }, [id, count, repo, loaded]) // 새 메시지가 올 때만 읽음 기록(다시 불러올 때마다 쓰지 않음)
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [count])
  const act = (p: Promise<unknown>) => p.catch((e) => setNote(t(errorKey(e))))
  const presence = (seen: number) => { const ago = Date.now() - seen; if (ago < ONLINE_MS) return `● ${t('chat.online')}`; const m = Math.floor(ago / 60000); return m < 60 ? t('chat.seenMin', { n: m }) : m < 1440 ? t('chat.seenHour', { n: Math.floor(m / 60) }) : t('chat.seenDay', { n: Math.floor(m / 1440) }) }
  return (
    <Gate><Split activeId={id}>
      {conv.loading ? <p className="cx-pick">{t('common.loading')}</p> : !conv.data || !me ? <p className="cx-pick" data-testid="conv-missing">{t('common.notFound')}</p> : (() => {
        const th = conv.data.thread; const direct = th.kind !== 'group'; const other = conv.data.members.find((m) => m.id === otherId)
        const plaza = id === PLAZA_ROOM; const name = direct ? other?.nickname ?? '?' : plaza ? t('plaza.common') : th.title; const pinned = pins.includes(id)
        const nameOf = (uid: string) => conv.data!.members.find((m) => m.id === uid)?.nickname ?? '?'
        return (
          <section className="cx-room">
            <header className="cx-head">
              <div className="cx-headrow">
                {!wide && <Link to="/chat" className="cx-back" aria-label={t('chat.title')}>{Icon.back({ size: 20 })}</Link>}
                <Av kind={th.kind} name={name} badge={false} size={36} />
                <div className="cx-title">
                  <div className="cx-titlerow"><h2>{name}</h2>
                    <label className="cx-langchip"><select aria-label={t('settings.language')} value={language} onChange={(e) => setLanguage(e.target.value as typeof language)} data-testid="lang-select">{LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}</select>{direct && other && other.language.slice(0, 2) !== language.slice(0, 2) && <span>↔ {other.language.slice(0, 2).toUpperCase()}</span>}</label>
                  </div>
                  <p>{direct ? <>{other && <span data-testid="presence">{presence(other.lastSeen)}</span>} · {t('chat.private')}</> : t('chat.membersN', { n: conv.data.members.length })}</p>
                </div>
                <div className="cx-tools">
                  <button type="button" className={`call-ic${pinned ? ' on' : ''}`} aria-label={pinned ? t('chat.unpin') : t('chat.pin')} aria-pressed={pinned} data-testid="room-pin" onClick={() => { if (!toggle(id)) setNote(t('chat.pinMax')) }}>{Icon.star({ size: 16 })}</button>
                  {!plaza && <CallPanel threadId={id} meId={me.id} peer={name} onRecord={(r) => void repo.sendRich(id, { kind: 'call', meta: { mode: r.mode, result: r.result, seconds: r.seconds } }).catch(() => undefined)} />}
                </div>
              </div>
              <div className="cx-ai">
                <span className="cx-aichip">{t('chat.ai')}</span><span className="cx-aitext">{t(auto ? 'chat.aiOn' : 'chat.aiOff')}</span>
                <button type="button" role="switch" aria-checked={auto} aria-label={t('chat.autoTranslate')} className={`cx-toggle${auto ? ' on' : ''}`} data-testid="auto-translate" onClick={() => { setAuto(!auto); writePref(autoKey, !auto) }}>{auto ? 'ON' : 'OFF'}</button>
              </div>
            </header>
            <div className="cx-ctx">
              {about.data && (
                <div className="cx-post" data-testid="chat-about">
                  <div><span className="cx-poststate">{t(`chat.kind.${th.kind}` as const)}</span><small>{t('chat.linked')}</small><b>{tx(about.data.title)}</b>{(about.data.price || about.data.city) && <small className="cx-postmeta">{[about.data.kind === 'room' ? Object.values(roomPay(about.data, language)).filter(Boolean).join(' · ') : about.data.price, about.data.city].filter(Boolean).join(' · ')}</small>}</div>
                  <Link to={pathOf(about.data)} className="cx-postbtn">{t('chat.viewPost')}</Link>
                </div>
              )}
              <div className="cx-chips">
                <button type="button" className={aptOpen ? 'on' : ''} aria-expanded={aptOpen} data-testid="chat-apt" onClick={() => setAptOpen((v) => !v)}>📅 {t('chat.aptCard')}</button>
                {direct && fstatus.data === 'none' && <button type="button" data-testid="friend-request" onClick={() => act(repo.requestFriend(otherId))}>＋ {t('chat.friendReq')}</button>}
                {direct && fstatus.data === 'accepted' && <span className="cx-chipok">✓ {t('chat.friend')}</span>}
                {direct && fstatus.data === 'pending-in' && <button type="button" onClick={() => act(repo.acceptFriend(otherId))}>{t('me.accept')}</button>}
                {direct && <button type="button" onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) void act(repo.report('member', otherId, r).then(() => setNote(t('common.reported')))) }}>{t('common.report')}</button>}
                {plaza && <button type="button" data-testid="plaza-leave" onClick={() => void act(repo.leaveRoom(id).then(() => nav('/plaza')))}>{t('chat.leave')}</button>}
                {direct && <button type="button" data-testid="block" onClick={() => void act(repo.block(otherId).then(() => nav('/chat')))}>{t('common.block')}</button>}
              </div>
              {!direct && !plaza && <RoomMembers thread={th} members={conv.data.members} meId={me.id} act={(p) => void act(p)} onLeave={() => void act(repo.leaveRoom(id).then(() => nav('/plaza')))} />}
            </div>
            <div className="cx-msgs" data-testid="msgs">
              <p className="cx-notice">{t('chat.cacheNote')}</p>
              {conv.data.messages.map((m, i, all) => {
                const mine = m.senderId === me.id; const day = new Date(m.createdAt).toLocaleDateString(language); const newDay = i === 0 || new Date(all[i - 1].createdAt).toLocaleDateString(language) !== day
                const readers = mine ? conv.data!.members.filter((x) => x.id !== me.id && (conv.data!.reads[x.id] ?? 0) >= m.createdAt).length : 0
                const quoted = m.replyTo ? all.find((x) => x.id === m.replyTo) ?? null : null
                const author = nameOf(m.senderId)
                return (
                  <div key={m.id} className="cx-item">
                    {newDay && <div className="cx-day" data-testid="msg-day"><span>{day}</span></div>}
                    <MessageBubble auto={auto && i >= all.length - 20} m={m} mine={mine} author={author} avatar={<Av kind={direct ? 'dm' : th.kind} name={author} badge={false} size={32} />} time={new Date(m.createdAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}
                      readLabel={readers > 0 ? (direct ? t('chat.read') : t('chat.readN', { n: readers })) : ''} quoted={quoted} quotedAuthor={quoted ? nameOf(quoted.senderId) : ''}
                      onReply={() => setReplyTo(m)} onForward={() => setFwd(m)} onEdit={(txt) => void act(repo.editMessage(m.id, txt))} onDelete={() => void act(repo.deleteMessage(m.id))} onRespond={(a) => void act(repo.respondAppointment(m.id, a))} />
                  </div>
                )
              })}<div ref={endRef} />
            </div>
            {fwd && <ForwardPicker fromId={id} onCancel={() => setFwd(null)} onSend={(to) => { const text = fwd.text; setFwd(null); void act(repo.sendRich(to, { kind: 'text', text }).then(() => setNote(t('chat.forwarded')))) }} />}
            {note && <p className="cx-note" data-testid="chat-note">{note}</p>}
            <Composer replyTo={replyTo} replyAuthor={replyTo ? nameOf(replyTo.senderId) : ''} onCancelReply={() => setReplyTo(null)} onNote={setNote} aptOpen={aptOpen} onAptOpen={setAptOpen}
              onText={async (v) => { try { await repo.sendRich(id, { kind: 'text', text: v, replyTo: replyTo?.id ?? null }); setReplyTo(null); setNote('') } catch (e) { setNote(t(errorKey(e))); throw e } }}
              onRich={async (o) => { try { await repo.sendRich(id, { ...o, replyTo: replyTo?.id ?? null }); setReplyTo(null); setNote('') } catch (e) { setNote(t(errorKey(e))); throw e } }}
              upload={(f, name) => repo.uploadChatFile(id, f, name)} />
          </section>
        )
      })()}
    </Split></Gate>
  )
}
