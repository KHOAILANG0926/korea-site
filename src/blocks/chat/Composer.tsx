import { useRef, useState } from 'react'
import type { ChatFile } from '../../platform/data/repo'
import type { Message, MessageKind } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'

const MAX_BYTES = 20 * 1024 * 1024
const kindOfFile = (f: File): MessageKind => (f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'file')
export interface Outgoing { kind: MessageKind; text?: string; meta?: Record<string, unknown> }

/** 입력줄: 글자·첨부·음성 녹음·일정 제안·답장 표시. 보내기 실패하면 입력을 남긴다(부모가 reject). */
export default function Composer({ replyTo, replyAuthor, onCancelReply, onText, onRich, upload, onNote }: {
  replyTo: Message | null; replyAuthor: string; onCancelReply: () => void
  onText: (text: string) => Promise<void>; onRich: (o: Outgoing) => Promise<void>
  upload: (file: File | Blob, name: string) => Promise<ChatFile>; onNote: (msg: string) => void
}) {
  const { t } = useI18n(); const [text, setText] = useState(''); const fileEl = useRef<HTMLInputElement>(null)
  const [rec, setRec] = useState<{ mr: MediaRecorder; chunks: Blob[]; startedAt: number } | null>(null)
  const [apt, setApt] = useState(false); const [at, setAt] = useState(''); const [place, setPlace] = useState('')
  const send = async (fn: () => Promise<void>, after?: () => void) => { try { await fn(); after?.() } catch (e) { onNote((e as { message?: string })?.message === 'too_big' ? t('chat.fileTooBig') : t('err.unknown')) } }
  const attach = (f: File) => { if (f.size > MAX_BYTES) { onNote(t('chat.fileTooBig')); return } void send(async () => { const meta = await upload(f, f.name); await onRich({ kind: kindOfFile(f), meta: { ...meta } }) }) }
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const mr = new MediaRecorder(stream); const chunks: Blob[] = []
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }; mr.start(); setRec({ mr, chunks, startedAt: Date.now() })
    } catch { onNote(t('chat.micDenied')) }
  }
  const stopRec = (sendIt: boolean) => {
    if (!rec) return; const { mr, chunks } = rec; setRec(null)
    mr.onstop = () => { mr.stream.getTracks().forEach((x) => x.stop()); if (!sendIt || !chunks.length) return; const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }); const seconds = Math.round((Date.now() - rec.startedAt) / 1000); void send(async () => { const f = await upload(blob, `voice.${blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm'}`); await onRich({ kind: 'voice', meta: { ...f, seconds } }) }) }
    mr.stop()
  }
  return (
    <div className="cm-composer">
      {replyTo && <div className="cm-replybar" data-testid="reply-bar"><span>↩ <b>{replyAuthor}</b> {replyTo.text || t(`chat.kindLabel.${replyTo.kind ?? 'text'}` as const)}</span> <button type="button" className="link" onClick={onCancelReply}>✕</button></div>}
      {apt && (
        <form className="cm-aptform" data-testid="apt-form" onSubmit={(e) => { e.preventDefault(); if (!at) return; void send(() => onRich({ kind: 'appointment', text: '', meta: { at: new Date(at).toISOString(), place: place.trim() } }), () => { setApt(false); setAt(''); setPlace('') }) }}>
          <input type="datetime-local" data-testid="apt-at" value={at} onChange={(e) => setAt(e.target.value)} required /> <input data-testid="apt-place" placeholder={t('chat.apt.place')} value={place} maxLength={100} onChange={(e) => setPlace(e.target.value)} /> <button data-testid="apt-send">{t('chat.apt.send')}</button>
        </form>
      )}
      <form className="row" onSubmit={(e) => { e.preventDefault(); const v = text; if (v.trim()) { setText(''); onText(v).catch(() => { setText((cur) => cur || v) }) } }}>
        <button type="button" aria-label={t('chat.attach')} data-testid="chat-attach" onClick={() => fileEl.current?.click()}>＋</button>
        <input ref={fileEl} type="file" hidden data-testid="chat-file" accept="image/*,video/mp4,video/webm,application/pdf,text/plain" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) attach(f) }} />
        <button type="button" aria-label={t('chat.apt.title')} data-testid="chat-apt" onClick={() => setApt((v) => !v)}>📅</button>
        <input data-testid="chat-input" placeholder={rec ? t('chat.recording') : t('chat.input')} value={text} disabled={!!rec} onChange={(e) => setText(e.target.value)} />
        {rec ? <><button type="button" data-testid="rec-send" onClick={() => stopRec(true)}>■ {t('common.send')}</button><button type="button" onClick={() => stopRec(false)}>✕</button></>
          : <><button type="button" aria-label={t('chat.record')} data-testid="chat-record" onClick={() => void startRec()}>🎤</button><button data-testid="chat-send">{t('common.send')}</button></>}
      </form>
    </div>
  )
}
