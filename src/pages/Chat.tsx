import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { StoreError, store, useStore } from '../core'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'
import MessageText from '../ui/MessageText'
import CallPanel from '../ui/CallPanel'

export function Inbox() {
  const { t } = useI18n(); const threads = useStore(() => store.myThreads()); const me = useStore(() => store.me())
  return (
    <Gate>
      <section>
        <h2>{t('chat.title')}</h2>
        {threads.length === 0 && <p className="muted">{t('chat.empty')}</p>}
        <ul className="list">{threads.map((th) => {
          const other = store.member(th.memberIds.find((x) => x !== me?.id) ?? '')
          const last = store.lastMessage(th.id); const un = store.unreadCount(th.id)
          return <li key={th.id} data-testid="thread"><Link to={`/chat/${th.id}`}><b>{th.kind === 'group' ? th.title : other?.nickname}</b> <small>[{t(`chat.kind.${th.kind}` as const)}]</small>{last && <small> · {last.text.slice(0, 30)}</small>}</Link>{un > 0 && <b className="badge">{un}</b>}</li>
        })}</ul>
      </section>
    </Gate>
  )
}

export function Conversation() {
  const { id = '' } = useParams(); const { t } = useI18n(); const nav = useNavigate()
  const me = useStore(() => store.me()); const th = useStore(() => store.thread(id)); const msgs = useStore(() => store.messagesOf(id))
  const [text, setText] = useState(''); const [note, setNote] = useState(''); const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => { store.markRead(id) }, [id, msgs.length])
  useEffect(() => { endRef.current?.scrollIntoView?.() }, [msgs.length])
  if (!me) return <Gate><span /></Gate>
  if (!th) return <p className="muted">{t('chat.empty')}</p>
  const otherId = th.memberIds.find((x) => x !== me.id) ?? ''; const other = store.member(otherId); const direct = th.kind !== 'group'
  const send = () => { try { store.send(id, text); setText(''); setNote('') } catch (e) { setNote(e instanceof StoreError && e.code === 'blocked' ? t('common.blocked') : '') } }
  const edge = direct ? store.friendEdge(me.id, otherId) : null
  return (
    <section className="conv">
      <h2>{direct ? other?.nickname : th.title} <small>[{t(`chat.kind.${th.kind}` as const)}]</small></h2>
      {direct && (
        <div className="row">
          {!edge && <button onClick={() => store.requestFriend(otherId)}>{t('chat.friendReq')}</button>}
          {edge?.status === 'accepted' && <span>✓ {t('chat.friend')}</span>}
          <button onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) { store.report('member', otherId, r); setNote(t('common.reported')) } }}>{t('common.report')}</button>
          <button data-testid="block" onClick={() => { store.block(otherId); nav('/chat') }}>{t('common.block')}</button>
        </div>
      )}
      {!direct && <div className="row"><small>{t('chat.members')}: {th.memberIds.map((x) => store.member(x)?.nickname).join(', ')}</small><button onClick={() => { store.leaveRoom(id); nav('/plaza') }}>{t('chat.leave')}</button></div>}
      <CallPanel threadId={id} meId={me.id} />
      <div className="msgs" data-testid="msgs">{msgs.map((m) => (
        <p key={m.id} className={m.senderId === me.id ? 'mine' : 'theirs'} data-testid="msg"><small>{store.member(m.senderId)?.nickname}</small><br /><MessageText text={m.text} /></p>
      ))}<div ref={endRef} /></div>
      {note && <p className="muted">{note}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); send() }}>
        <input data-testid="chat-input" placeholder={t('chat.input')} value={text} onChange={(e) => setText(e.target.value)} /><button data-testid="chat-send">{t('common.send')}</button>
      </form>
    </section>
  )
}
