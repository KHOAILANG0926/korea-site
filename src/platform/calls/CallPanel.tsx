import { useEffect, useMemo, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import { realtimeSignaling } from './signaling'
import type { Signal } from './signaling'
import { CallSession, declineCall, type CallState } from './session'
import { takeOffer } from './ring'
import { useI18n } from '../i18n'

export interface CallRecord { mode: 'voice' | 'video'; result: 'ended' | 'missed' | 'declined'; seconds: number }
/** onRecord: 건 사람 쪽에서만, 통화가 끝나면(연결됐으면 'ended'+초, 연결 전에 끝나면 'missed') 한 번 부른다 → 대화에 통화 기록으로 남김. */
export default function CallPanel({ threadId, meId, onRecord }: { threadId: string; meId: string; onRecord?: (r: CallRecord) => void }) {
  const { t } = useI18n(); const repo = useRepo()
  const signaling = useMemo(() => realtimeSignaling(repo.realtime, threadId), [repo, threadId])
  const [state, setState] = useState<CallState>('idle')
  const [incoming, setIncoming] = useState<Extract<Signal, { type: 'offer' }> | null>(null)
  const session = useRef<CallSession | null>(null)
  const call = useRef<{ mode: 'voice' | 'video'; connectedAt: number | null } | null>(null) // 내가 건 통화만
  const [muted, setMuted] = useState(false); const [camOff, setCamOff] = useState(false); const [mode, setMode] = useState<'voice' | 'video'>('voice')
  const [since, setSince] = useState<number | null>(null); const [now, setNow] = useState(Date.now())
  const localEl = useRef<HTMLVideoElement>(null)
  const remoteEl = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    return signaling.onSignal((s) => {
      if (s.threadId === threadId && s.from !== meId && s.type === 'offer' && !s.restart && !session.current) { setIncoming(s); try { navigator.vibrate?.([300, 200, 300]) } catch { /* 진동 없음 */ } }
      if (s.threadId === threadId && s.type === 'hangup') setIncoming(null) // 건 쪽이 취소하면 받는 화면을 닫는다
    })
  }, [signaling, threadId, meId])

  const make = () => new CallSession(signaling, threadId, meId, {
    state: (s) => {
      setState(s)
      if (s === 'connected') { setSince((v) => v ?? Date.now()); if (call.current && !call.current.connectedAt) call.current.connectedAt = Date.now() }
      if (s === 'ended' || s === 'error' || s === 'declined') {
        session.current = null; setSince(null); setMuted(false); setCamOff(false)
        const c = call.current; call.current = null
        if (c) onRecord?.({ mode: c.mode, result: c.connectedAt ? 'ended' : s === 'declined' ? 'declined' : 'missed', seconds: c.connectedAt ? Math.round((Date.now() - c.connectedAt) / 1000) : 0 })
      }
    },
    local: (m) => { if (localEl.current) localEl.current.srcObject = m },
    remote: (m) => { if (remoteEl.current) remoteEl.current.srcObject = m },
  })
  const start = (media: 'voice' | 'video') => { setMode(media); call.current = { mode: media, connectedAt: null }; session.current = make(); void session.current.start(media) }
  const accept = () => { if (!incoming) return; setMode(incoming.media); session.current = make(); void session.current.answer(incoming); setIncoming(null) }
  // 다른 화면의 수신 창에서 이미 "받기"를 눌렀으면 이 화면이 열리자마자 받는다.
  useEffect(() => { const o = takeOffer(threadId); if (o && !session.current) { setMode(o.media); session.current = make(); void session.current.answer(o) } }, [threadId]) // eslint-disable-line react-hooks/exhaustive-deps
  const decline = () => { declineCall(signaling, threadId, meId); setIncoming(null) }
  const active = state === 'calling' || state === 'connected' || state === 'reconnecting'
  useEffect(() => { if (since === null) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [since])
  const sec = since ? Math.max(0, Math.round((now - since) / 1000)) : 0
  const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

  return (
    <div className="call" data-testid="call-panel">
      {!active && !incoming && (
        <div className="row">
          <button data-testid="call-voice" onClick={() => start('voice')}>🎤 {t('chat.call.voice')}</button>
          <button data-testid="call-video" onClick={() => start('video')}>📹 {t('chat.call.video')}</button>
        </div>
      )}
      {incoming && !active && <div className="row" data-testid="call-incoming"><strong>{incoming.media === 'video' ? '📹' : '🎤'} {t('chat.call.incoming')}</strong><button data-testid="call-accept" onClick={accept}>{t('chat.call.accept')}</button><button data-testid="call-decline" onClick={decline}>{t('chat.call.decline')}</button></div>}
      <div className="videos" hidden={!active || mode !== 'video'}>
        <video ref={remoteEl} autoPlay playsInline data-testid="remote-video" />
        <video ref={localEl} autoPlay playsInline muted />
      </div>
      {active && (
        <div className="row call-bar">
          <span data-testid="call-state" data-state={state}>{state === 'connected' ? clock : t(`chat.call.state.${state}` as const)}</span>
          <button type="button" data-testid="call-mute" aria-pressed={muted} onClick={() => { session.current?.setMuted(!muted); setMuted(!muted) }}>{muted ? '🔇' : '🎙'} {t(muted ? 'chat.call.unmute' : 'chat.call.mute')}</button>
          {mode === 'video' && <button type="button" data-testid="call-camera" aria-pressed={camOff} onClick={() => { session.current?.setCamera(camOff); setCamOff(!camOff) }}>{camOff ? '📷' : '🚫'} {t(camOff ? 'chat.call.cameraOn' : 'chat.call.cameraOff')}</button>}
          {mode === 'video' && <button type="button" data-testid="call-flip" onClick={() => void session.current?.switchCamera()}>🔄 {t('chat.call.flip')}</button>}
          <button type="button" data-testid="call-hangup" onClick={() => session.current?.hangup()}>{t(state === 'calling' && !call.current?.connectedAt && call.current ? 'chat.call.cancel' : 'chat.call.hangup')}</button>
        </div>
      )}
      {state === 'declined' && <p className="muted" data-testid="call-declined">{t('chat.call.declined')}</p>}
      {state === 'error' && <p className="muted" data-testid="call-error">⚠ {t('chat.call.failed')}</p>}
    </div>
  )
}
