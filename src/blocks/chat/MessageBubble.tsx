import { useEffect, useState } from 'react'
import { useRepo } from '../../platform/data/provider'
import type { ChatFile } from '../../platform/data/repo'
import type { Message } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import MessageText from '../../platform/ui/MessageText'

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
  return <a href={url} target="_blank" rel="noreferrer" download={f.name} data-testid="msg-file">📎 {f.name ?? t('chat.file')}{f.size ? ` (${Math.max(1, Math.round(f.size / 1024))}KB)` : ''}</a>
}

export default function MessageBubble({ auto, m, mine, author, time, readLabel, quoted, quotedAuthor, onReply, onForward, onEdit, onDelete, onRespond }: {
  auto: boolean; m: Message; mine: boolean; author: string; time: string; readLabel: string; quoted: Message | null; quotedAuthor: string
  onReply: () => void; onForward: () => void; onEdit: (text: string) => void; onDelete: () => void; onRespond: (a: 'accepted' | 'declined') => void
}) {
  const { t, language } = useI18n(); const kind = m.kind ?? 'text'; const [editing, setEditing] = useState(false); const [draft, setDraft] = useState(m.text)
  const deleted = !!m.deletedAt; const canEdit = mine && !deleted && kind === 'text' && Date.now() - m.createdAt < EDIT_WINDOW_MS
  const meta = (m.meta ?? {}) as Record<string, unknown>
  const body = deleted ? <em className="muted" data-testid="msg-deleted">{t('chat.deleted')}</em>
    : kind === 'text' ? <MessageText text={m.text} messageId={m.id} auto={auto && !mine} same={!!m.lang && m.lang.slice(0, 2) === language.slice(0, 2)} />
    : kind === 'call' ? <span data-testid="msg-call">{meta.result === 'ended' ? '📞' : '📵'} {meta.mode === 'video' ? t('chat.call.video') : t('chat.call.voice')} · {meta.result === 'missed' ? t('chat.call.missed') : meta.result === 'declined' ? t('chat.call.declinedRecord') : fmtSec(Number(meta.seconds ?? 0))}</span>
    : kind === 'appointment' ? (
      <span className="cm-apt" data-testid="msg-appointment">
        <b>📅 {meta.at ? new Date(String(meta.at)).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' }) : ''}</b>
        {meta.place ? <span> · {String(meta.place)}</span> : null}
        {m.text && <span className="muted"><br />{m.text}</span>}
        <br />
        {meta.state === 'pending' && !mine && <><button type="button" data-testid="apt-accept" onClick={() => onRespond('accepted')}>{t('chat.apt.accept')}</button> <button type="button" data-testid="apt-decline" onClick={() => onRespond('declined')}>{t('chat.apt.decline')}</button></>}
        {meta.state === 'pending' && mine && <small className="muted">{t('chat.apt.pending')}</small>}
        {meta.state === 'accepted' && <small data-testid="apt-state">✓ {t('chat.apt.accepted')}</small>}
        {meta.state === 'declined' && <small data-testid="apt-state">✕ {t('chat.apt.declined')}</small>}
      </span>
    ) : <><Attachment m={m} />{m.text && <><br />{m.text}</>}</>
  return (
    <p className={mine ? 'mine' : 'theirs'} data-testid="msg">
      <small>{mine ? '' : `${author} · `}{time}{m.editedAt && !deleted ? ` · ${t('chat.edited')}` : ''}</small><br />
      {quoted && !deleted && <span className="cm-quote" data-testid="msg-quote"><b>{quotedAuthor}</b> {quoted.deletedAt ? t('chat.deleted') : quoted.text || t(`chat.kindLabel.${quoted.kind ?? 'text'}` as const)}</span>}
      {editing ? (
        <span><input data-testid="edit-input" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} /> <button type="button" data-testid="edit-save" onClick={() => { if (draft.trim()) { onEdit(draft); setEditing(false) } }}>{t('common.save')}</button> <button type="button" onClick={() => { setEditing(false); setDraft(m.text) }}>{t('common.cancel')}</button></span>
      ) : body}
      {mine && readLabel && <small className="cm-read" data-testid="msg-read"> {readLabel}</small>}
      {!deleted && !editing && (
        <span className="cm-actions">
          <button type="button" className="link" data-testid="msg-reply" onClick={onReply}>{t('chat.reply')}</button>
          {kind === 'text' && <button type="button" className="link" data-testid="msg-forward" onClick={onForward}>{t('chat.forward')}</button>}
          {canEdit && <button type="button" className="link" data-testid="msg-edit" onClick={() => { setDraft(m.text); setEditing(true) }}>{t('chat.edit')}</button>}
          {mine && <button type="button" className="link" data-testid="msg-delete" onClick={() => { if (window.confirm(t('chat.deleteAsk'))) onDelete() }}>{t('chat.delete')}</button>}
        </span>
      )}
    </p>
  )
}
