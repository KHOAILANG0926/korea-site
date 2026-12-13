import { useEffect, useState, type ReactNode } from 'react'
import { useRepo } from '../../platform/data/provider'
import type { ChatFile } from '../../platform/data/repo'
import type { Message } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import MessageText from '../../platform/ui/MessageText'
import { Icon } from '../../platform/ui/icons'

const EDIT_WINDOW_MS = 24 * 3600 * 1000

/** 비공개 첨부는 짧게 유효한 서명 주소로만 연다. */
function useAttachment(path: string | undefined) {
  const repo = useRepo(); const [url, setUrl] = useState('')
  useEffect(() => { let alive = true; setUrl(''); if (path) void repo.attachmentUrl(path).then((u) => { if (alive) setUrl(u) }, () => undefined); return () => { alive = false } }, [repo, path])
  return url
}
const fileOf = (m: Message): Partial<ChatFile> => (m.meta ?? {}) as Partial<ChatFile>
const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function Attachment({ m }: { m: Message }) {
  const f = fileOf(m); const url = useAttachment(f.path); const { t } = useI18n()
  if (!url) return <span className="muted" data-testid="attach-loading">{t('common.loading')}</span>
  if (m.kind === 'image') return <a href={url} target="_blank" rel="noreferrer"><img className="cm-img" src={url} alt={f.name ?? ''} data-testid="msg-image" /></a>
  if (m.kind === 'video') return <video className="cm-img" src={url} controls playsInline data-testid="msg-video" />
  if (m.kind === 'voice') return <audio src={url} controls data-testid="msg-voice" />
  return <a className="cx-file" href={url} target="_blank" rel="noreferrer" download={f.name} data-testid="msg-file"><span>📄</span><span><b>{f.name ?? t('chat.file')}</b>{f.size ? <small>{Math.max(1, Math.round(f.size / 1024))}KB</small> : null}</span></a>
}

/** 말풍선(확정 시안 v2): 상대 = 아바타+이름+흰 카드, 나 = 남색 카드. 통화 기록은 가운데 알약, 일정은 파란 테두리 카드. 답장은 항상, 전달·수정·삭제는 올렸을 때 보인다. */
export default function MessageBubble({ auto, m, mine, author, avatar, time, readLabel, quoted, quotedAuthor, onReply, onForward, onEdit, onDelete, onRespond }: {
  auto: boolean; m: Message; mine: boolean; author: string; avatar: ReactNode; time: string; readLabel: string; quoted: Message | null; quotedAuthor: string
  onReply: () => void; onForward: () => void; onEdit: (text: string) => void; onDelete: () => void; onRespond: (a: 'accepted' | 'declined') => void
}) {
  const { t, language } = useI18n(); const kind = m.kind ?? 'text'; const [editing, setEditing] = useState(false); const [draft, setDraft] = useState(m.text)
  const deleted = !!m.deletedAt; const canEdit = mine && !deleted && kind === 'text' && Date.now() - m.createdAt < EDIT_WINDOW_MS
  const meta = (m.meta ?? {}) as Record<string, unknown>
  if (kind === 'call' && !deleted) {
    const res = meta.result === 'missed' ? t('chat.call.missed') : meta.result === 'declined' ? t('chat.call.declinedRecord') : `${t('chat.call.ended')} (${fmtSec(Number(meta.seconds ?? 0))})`
    return <div className="cx-row cx-center" data-testid="msg"><span className="cx-pill" data-testid="msg-call">{meta.mode === 'video' ? Icon.video({ size: 14 }) : Icon.phone({ size: 14 })} {meta.mode === 'video' ? t('chat.call.video') : t('chat.call.voice')} {res} <i>· {time}</i></span></div>
  }
  const actions = !deleted && !editing && (
    <span className="cx-acts">
      {kind === 'text' && <button type="button" data-testid="msg-forward" onClick={onForward}>{t('chat.forward')}</button>}
      {canEdit && <button type="button" data-testid="msg-edit" onClick={() => { setDraft(m.text); setEditing(true) }}>{t('chat.edit')}</button>}
      {mine && <button type="button" data-testid="msg-delete" onClick={() => { if (window.confirm(t('chat.deleteAsk'))) onDelete() }}>{t('chat.delete')}</button>}
    </span>
  )
  const foot = (
    <div className="cx-foot">
      {mine && readLabel && <b className="cx-read" data-testid="msg-read">{readLabel}</b>}{mine && readLabel && <span>·</span>}
      <span>{time}</span>{m.editedAt && !deleted && <span>· {t('chat.edited')}</span>}
      {!deleted && <button type="button" className="cx-reply" data-testid="msg-reply" onClick={onReply}>{t('chat.reply')}</button>}
      {actions}
    </div>
  )
  if (kind === 'appointment' && !deleted) {
    return (
      <div className={`cx-row ${mine ? 'cx-me' : 'cx-them'}`} data-testid="msg">
        <div className="cx-apt" data-testid="msg-appointment">
          <div className="cx-apt-top"><span className="cx-apt-badge">📅 {t('chat.apt.title')}</span><small>{time}</small></div>
          <b>{meta.at ? new Date(String(meta.at)).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' }) : ''}</b>
          {meta.place ? <p>📍 {String(meta.place)}</p> : null}
          {m.text && <p className="muted">{m.text}</p>}
          <div className="cx-apt-foot">
            {meta.state === 'pending' && !mine && <><button type="button" className="cx-btn" data-testid="apt-accept" onClick={() => onRespond('accepted')}>{t('chat.apt.accept')}</button><button type="button" className="cx-btn ghost" data-testid="apt-decline" onClick={() => onRespond('declined')}>{t('chat.apt.decline')}</button></>}
            {meta.state === 'pending' && mine && <small className="muted">{t('chat.apt.pending')}</small>}
            {meta.state === 'accepted' && <small className="cx-ok" data-testid="apt-state">✓ {t('chat.apt.accepted')}</small>}
            {meta.state === 'declined' && <small className="muted" data-testid="apt-state">✕ {t('chat.apt.declined')}</small>}
          </div>
        </div>
      </div>
    )
  }
  const body = deleted ? <p className="mt-main"><em className="muted" data-testid="msg-deleted">{t('chat.deleted')}</em></p>
    : kind === 'text' ? <MessageText text={m.text} messageId={m.id} auto={auto && !mine} same={!!m.lang && m.lang.slice(0, 2) === language.slice(0, 2)} />
    : <><div className="cx-media"><Attachment m={m} /></div>{m.text && <p className="mt-main">{m.text}</p>}</>
  const card = (
    <div className="cx-card">
      {quoted && !deleted && <div className="cx-quote" data-testid="msg-quote"><b>{quotedAuthor}</b><span>{quoted.deletedAt ? t('chat.deleted') : quoted.text || t(`chat.kindLabel.${quoted.kind ?? 'text'}` as const)}</span></div>}
      {editing ? (
        <div className="cx-edit"><input data-testid="edit-input" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} /><button type="button" className="cx-btn" data-testid="edit-save" onClick={() => { if (draft.trim()) { onEdit(draft); setEditing(false) } }}>{t('common.save')}</button><button type="button" className="cx-btn ghost" onClick={() => { setEditing(false); setDraft(m.text) }}>{t('common.cancel')}</button></div>
      ) : body}
    </div>
  )
  return mine
    ? <div className="cx-row cx-me" data-testid="msg">{card}{foot}</div>
    : <div className="cx-row cx-them" data-testid="msg">{avatar}<div className="cx-col"><p className="cx-author">{author}</p>{card}{foot}</div></div>
}
