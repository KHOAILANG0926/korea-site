import { useEffect, useRef, useState } from 'react'
import { broadcastSignaling } from '../calls/signaling'
import type { Signal } from '../calls/signaling'
import { CallSession, type CallState } from '../calls/session'
import { useI18n } from '../i18n'

const signaling = typeof BroadcastChannel !== 'undefined' ? broadcastSignaling() : null

export default function CallPanel({ threadId, meId }: { threadId: string; meId: string }) {
  const { t } = useI18n()
  const [state, setState] = useState<CallState>('idle')
  const [incoming, setIncoming] = useState<Extract<Signal, { type: 'offer' }> | null>(null)
  const session = useRef<CallSession | null>(null)
  const localEl = useRef<HTMLVideoElement>(null)
  const remoteEl = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!signaling) return
    return signaling.onSignal((s) => {
      if (s.threadId === threadId && s.from !== meId && s.type === 'offer' && !session.current) setIncoming(s)
      if (s.threadId === threadId && s.type === 'hangup') setIncoming(null)
    })
  }, [threadId, meId])

  const make = () => new CallSession(signaling!, threadId, meId, {
    state: (s) => { setState(s); if (s === 'ended' || s === 'error') session.current = null },
    local: (m) => { if (localEl.current) localEl.current.srcObject = m },
    remote: (m) => { if (remoteEl.current) remoteEl.current.srcObject = m },
  })
  const start = (media: 'voice' | 'video') => { session.current = make(); void session.current.start(media) }
  const accept = () => { if (!incoming) return; session.current = make(); void session.current.answer(incoming); setIncoming(null) }
  const active = state === 'calling' || state === 'connected'

  if (!signaling) return null
  return (
    <div className="call" data-testid="call-panel">
      {!active && !incoming && (
        <div className="row">
          <button data-testid="call-voice" onClick={() => start('voice')}>🎤 {t('chat.call.voice')}</button>
          <button data-testid="call-video" onClick={() => start('video')}>📹 {t('chat.call.video')}</button>
        </div>
      )}
      {incoming && !active && <div className="row"><strong>{t('chat.call.incoming')}</strong><button data-testid="call-accept" onClick={accept}>{t('chat.call.accept')}</button></div>}
      <div className="videos" hidden={!active}>
        <video ref={remoteEl} autoPlay playsInline data-testid="remote-video" />
        <video ref={localEl} autoPlay playsInline muted />
      </div>
      {active && <div className="row"><span data-testid="call-state">{state}</span><button onClick={() => session.current?.hangup()}>{t('chat.call.hangup')}</button></div>}
      {state === 'error' && <p className="muted" data-testid="call-error">⚠</p>}
    </div>
  )
}
