import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../platform/ui/icons'
import type { ChatFile } from '../../platform/data/repo'
import type { Message, MessageKind } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'

const MAX_BYTES = 20 * 1024 * 1024
const kindOfFile = (f: File): MessageKind => (f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'file')
export interface Outgoing { kind: MessageKind; text?: string; meta?: Record<string, unknown> }

const ACCEPT = { image: 'image/*', video: 'video/mp4,video/webm', file: 'application/pdf,text/plain', all: 'image/*,video/mp4,video/webm,application/pdf,text/plain' }

/** 입력줄(확정 시안 v2): + 서랍(사진·동영상·파일·음성) · 둥근 입력칸 · 파란 보내기. 녹음 중에는 남색 녹음 줄. 보내기 실패하면 입력을 남긴다(부모가 reject). */
export default function Composer({ replyTo, replyAuthor, onCancelReply, onText, onRich, upload, onNote, aptOpen, onAptOpen }: {
  replyTo: Message | null; replyAuthor: string; onCancelReply: () => void
  onText: (text: string) => Promise<void>; onRich: (o: Outgoing) => Promise<void>
  upload: (file: File | Blob, name: string) => Promise<ChatFile>; onNote: (msg: string) => void
  aptOpen: boolean; onAptOpen: (v: boolean) => void
}) {
  const { t } = useI18n(); const [text, setText] = useState(''); const fileEl = useRef<HTMLInputElement>(null); const [drawer, setDrawer] = useState(false)
  const [rec, setRec] = useState<{ mr: MediaRecorder; chunks: Blob[]; startedAt: number } | null>(null); const [now, setNow] = useState(Date.now())
  const [at, setAt] = useState(''); const [place, setPlace] = useState('')
  useEffect(() => { if (!rec) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id) }, [rec])
  const send = async (fn: () => Promise<void>, after?: () => void) => { try { await fn(); after?.() } catch (e) { onNote((e as { message?: string })?.message === 'too_big' ? t('chat.fileTooBig') : t('err.unknown')) } }
  const attach = (f: File) => { if (f.size > MAX_BYTES) { onNote(t('chat.fileTooBig')); return } void send(async () => { const meta = await upload(f, f.name); await onRich({ kind: kindOfFile(f), meta: { ...meta } }) }) }
  const pick = (k: keyof typeof ACCEPT) => { const el = fileEl.current; if (!el) return; el.accept = ACCEPT[k]; setDrawer(false); el.click() }
  const startRec = async () => {
    setDrawer(false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const mr = new MediaRecorder(stream); const chunks: Blob[] = []
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }; mr.start(); setRec({ mr, chunks, startedAt: Date.now() }); setNow(Date.now())
    } catch { onNote(t('chat.micDenied')) }
  }
  const stopRec = (sendIt: boolean) => {
    if (!rec) return; const { mr, chunks } = rec; setRec(null)
    mr.onstop = () => { mr.stream.getTracks().forEach((x) => x.stop()); if (!sendIt || !chunks.length) return; const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }); const seconds = Math.round((Date.now() - rec.startedAt) / 1000); void send(async () => { const f = await upload(blob, `voice.${blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm'}`); await onRich({ kind: 'voice', meta: { ...f, seconds } }) }) }
    mr.stop()
  }
  const recSec = rec ? Math.max(0, Math.round((now - rec.startedAt) / 1000)) : 0
  return (
    <div className="cx-composer">
      {replyTo && <div className="cx-replybar" data-testid="reply-bar"><div><b>{t('chat.replyTo', { n: replyAuthor })}</b><span>{replyTo.text || t(`chat.kindLabel.${replyTo.kind ?? 'text'}` as const)}</span></div><button type="button" aria-label={t('common.cancel')} onClick={onCancelReply}>✕</button></div>}
      {aptOpen && (
        <form className="cx-aptform" data-testid="apt-form" onSubmit={(e) => { e.preventDefault(); if (!at) return; void send(() => onRich({ kind: 'appointment', text: '', meta: { at: new Date(at).toISOString(), place: place.trim() } }), () => { onAptOpen(false); setAt(''); setPlace('') }) }}>
          <b>📅 {t('chat.apt.title')}</b>
          <input type="datetime-local" data-testid="apt-at" value={at} onChange={(e) => setAt(e.target.value)} required />
          <input data-testid="apt-place" placeholder={t('chat.apt.place')} value={place} maxLength={100} onChange={(e) => setPlace(e.target.value)} />
          <div className="cx-aptform-btns"><button type="button" className="cx-btn ghost" onClick={() => onAptOpen(false)}>{t('common.cancel')}</button><button className="cx-btn" data-testid="apt-send">{t('chat.apt.send')}</button></div>
        </form>
      )}
      {rec && (
        <div className="cx-recbar">
          <span className="cx-recdot" /><b>{t('chat.recordingN', { s: `${String(Math.floor(recSec / 60)).padStart(2, '0')}:${String(recSec % 60).padStart(2, '0')}` })}</b>
          <span className="cx-recbtns"><button type="button" className="cx-rec-cancel" onClick={() => stopRec(false)}>{t('common.cancel')}</button><button type="button" className="cx-rec-send" data-testid="rec-send" onClick={() => stopRec(true)}>{t('common.send')}</button></span>
        </div>
      )}
      {drawer && !rec && (
        <div className="cx-drawer" data-testid="chat-drawer">
          <button type="button" onClick={() => pick('image')}><span className="d-blue">🖼️</span>{t('chat.photo')}</button>
          <button type="button" onClick={() => pick('video')}><span className="d-sky">🎬</span>{t('chat.videoFile')}</button>
          <button type="button" onClick={() => pick('file')}><span className="d-amber">📄</span>{t('chat.docFile')}</button>
          <button type="button" data-testid="chat-record" onClick={() => void startRec()}><span className="d-rose">🎙️</span>{t('chat.voiceMsg')}</button>
        </div>
      )}
      <form className="cx-inputbar" onSubmit={(e) => { e.preventDefault(); const v = text; if (v.trim()) { setText(''); onText(v).catch(() => { setText((cur) => cur || v) }) } }}>
        <button type="button" className="cx-plus" aria-label={t('chat.attach')} aria-expanded={drawer} data-testid="chat-attach" onClick={() => setDrawer((v) => !v)}>{drawer ? '×' : '+'}</button>
        <input ref={fileEl} type="file" hidden data-testid="chat-file" accept={ACCEPT.all} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) attach(f) }} />
        <input className="cx-input" data-testid="chat-input" placeholder={rec ? t('chat.recording') : t('chat.input')} value={text} disabled={!!rec} onChange={(e) => setText(e.target.value)} />
        <button className="cx-send" data-testid="chat-send" aria-label={t('common.send')} disabled={!!rec}>{Icon.send({ size: 16 })}</button>
      </form>
    </div>
  )
}
