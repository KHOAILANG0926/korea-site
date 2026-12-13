import { useEffect, useMemo, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import { realtimeSignaling } from './signaling'
import type { Signal } from './signaling'
import { CallSession, type CallState } from './session'
import { useI18n } from '../i18n'

export interface CallRecord { mode: 'voice' | 'video'; result: 'ended' | 'missed'; seconds: number }
/** onRecord: 건 사람 쪽에서만, 통화가 끝나면(연결됐으면 'ended'+초, 연결 전에 끝나면 'missed') 한 번 부른다 → 대화에 통화 기록으로 남김. */
export default function CallPanel({ threadId, meId, onRecord }: { threadId: string; meId: string; onRecord?: (r: CallRecord) => void }) {
  const { t } = useI18n(); const repo = useRepo()
  const signaling = useMemo(() => realtimeSignaling(repo.realtime, threadId), [repo, threadId])
  const [state, setState] = useState<CallState>('idle')
  const [incoming, setIncoming] = useState<Extract<Signal, { type: 'offer' }> | null>(null)
  const session = useRef<CallSession | null>(null)
  const call = useRef<{ mode: 'voice' | 'video'; connectedAt: number | null } | null>(null) // 내가 건 통화만
  const localEl = useRef<HTMLVideoElement>(null)
  const remoteEl = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    return signaling.onSignal((s) => {
      if (s.threadId === threadId && s.from !== meId && s.type === 'offer' && !session.current) setIncoming(s)
      if (s.threadId === threadId && s.type === 'hangup') setIncoming(null)
    })
  }, [signaling, threadId, meId])

  const make = () => new CallSession(signaling, threadId, meId, {
    state: (s) => {
      setState(s)
      if (s === 'connected' && call.current) call.current.connectedAt = Date.now()
      if (s === 'ended' || s === 'error') {
        session.current = null
        const c = call.current; call.current = null
        if (c) onRecord?.({ mode: c.mode, result: c.connectedAt ? 'ended' : 'missed', seconds: c.connectedAt ? Math.round((Date.now() - c.connectedAt) / 1000) : 0 })
      }
    },
    local: (m) => { if (localEl.current) localEl.current.srcObject = m },
    remote: (m) => { if (remoteEl.current) remoteEl.current.srcObject = m },
  })
  const start = (media: 'voice' | 'video') => { call.current = { mode: media, connectedAt: null }; session.current = make(); void session.current.start(media) }
  const accept = () => { if (!incoming) return; session.current = make(); void session.current.answer(incoming); setIncoming(null) }
  const active = state === 'calling' || state === 'connected'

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
