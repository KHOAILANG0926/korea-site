import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CallPanel from '../../platform/calls/CallPanel'
import { useListingPath } from '../../platform/blocks'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import Gate from '../../platform/ui/Gate'
import MessageText from '../../platform/ui/MessageText'
import { errorKey } from '../../platform/ui/errorText'

export function Inbox() {
  const { t } = useI18n(); const threads = useAsync((r) => r.threads(), [], { needsLogin: true }); const [kind, setKind] = useState<'' | 'dm' | 'group' | 'job' | 'trade'>('')
  const all = threads.data ?? []; const shown = kind ? all.filter((s) => s.thread.kind === kind) : all
  const unreadOf = (k: string) => all.filter((s) => !k || s.thread.kind === k).reduce((n, s) => n + s.unread, 0)
  return (
    <Gate>
      <section>
        <h2>{t('chat.title')}</h2>
        <div className="chips" data-testid="chat-kinds">{(['', 'dm', 'group', 'job', 'trade'] as const).map((k) => (
          <button key={k} type="button" className={`chip${kind === k ? ' on' : ''}`} data-testid={`chat-kind-${k || 'all'}`} onClick={() => setKind(k)}>{k ? t(`chat.kind.${k}` as const) : t('common.all')}{unreadOf(k) > 0 && <b className="badge"> {unreadOf(k)}</b>}</button>
        ))}</div>
        {!threads.loading && shown.length === 0 && <p className="muted">{t('chat.empty')}</p>}
        <ul className="list">{shown.map((s) => (
          <li key={s.thread.id} data-testid="thread"><Link to={`/chat/${s.thread.id}`}><b>{s.title}</b> <small>[{t(`chat.kind.${s.thread.kind}` as const)}]</small>{s.last && <small> · {s.last.text.slice(0, 30)}</small>}</Link>{s.unread > 0 && <b className="badge" data-testid="thread-unread">{s.unread}</b>}</li>
        ))}</ul>
      </section>
    </Gate>
  )
}

export function Conversation() {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const pathOf = useListingPath()
  const conv = useAsync((r) => r.conversation(id), [id], { needsLogin: true })
  const [text, setText] = useState(''); const [note, setNote] = useState(''); const endRef = useRef<HTMLDivElement>(null)
  const count = conv.data?.messages.length ?? 0
  const otherId = conv.data && conv.data.thread.kind !== 'group' ? conv.data.thread.memberIds.find((x) => x !== me?.id) ?? '' : ''
  const refId = conv.data?.thread.ref?.startsWith('listing:') ? conv.data.thread.ref.slice(8) : ''
  const about = useAsync(async (r) => (refId ? r.listing(refId) : null), [refId])
  const fstatus = useAsync(async (r) => (otherId ? r.friendStatus(otherId) : 'none'), [otherId])
  useEffect(() => { if (count >= 0 && conv.data) void repo.markRead(id).catch(() => undefined) }, [id, count, repo, conv.data])
  useEffect(() => { endRef.current?.scrollIntoView?.() }, [count])
  const act = (p: Promise<unknown>) => p.catch((e) => setNote(t(errorKey(e))))
  return (
    <Gate>
      {conv.loading ? <p className="muted">{t('common.loading')}</p> : !conv.data || !me ? <p className="muted" data-testid="conv-missing">{t('common.notFound')}</p> : (() => {
        const th = conv.data.thread; const direct = th.kind !== 'group'; const other = conv.data.members.find((m) => m.id === otherId)
        const nameOf = (uid: string) => conv.data!.members.find((m) => m.id === uid)?.nickname ?? '?'
        return (
          <section className="conv">
            <h2>{direct ? other?.nickname : th.title} <small>[{t(`chat.kind.${th.kind}` as const)}]</small></h2>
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
            {!direct && <div className="row"><small>{t('chat.members')}: {conv.data.members.map((m) => m.nickname).join(', ')}</small><button onClick={() => void act(repo.leaveRoom(id).then(() => nav('/plaza')))}>{t('chat.leave')}</button></div>}
            <CallPanel threadId={id} meId={me.id} />
            <div className="msgs" data-testid="msgs">{conv.data.messages.map((m) => (
              <p key={m.id} className={m.senderId === me.id ? 'mine' : 'theirs'} data-testid="msg"><small>{nameOf(m.senderId)} · {new Date(m.createdAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</small><br /><MessageText text={m.text} /></p>
            ))}<div ref={endRef} /></div>
            {note && <p className="muted">{note}</p>}
            <form className="row" onSubmit={(e) => { e.preventDefault(); const v = text; if (v.trim()) { setText(''); void act(repo.send(id, v).then(() => setNote(''))) } }}>
              <input data-testid="chat-input" placeholder={t('chat.input')} value={text} onChange={(e) => setText(e.target.value)} /><button data-testid="chat-send">{t('common.send')}</button>
            </form>
          </section>
        )
      })()}
    </Gate>
  )
}
