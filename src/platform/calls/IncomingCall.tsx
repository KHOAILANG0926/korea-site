import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAsync, useRepo } from '../data/provider'
import { useI18n } from '../i18n'
import { realtimeSignaling, type Signal } from './signaling'
import { declineCall } from './session'
import { holdOffer } from './ring'

type Offer = Extract<Signal, { type: 'offer' }>
const WATCH = 30 // 최근 대화방 수(대화방 = 실시간 주제 하나)
const RING_MS = 45_000

/** 앱 어느 화면에 있어도 내 대화방으로 걸려 온 통화를 띄운다. 그 대화방 화면에서는 CallPanel이 직접 받으므로 띄우지 않는다. */
export default function IncomingCall({ meId }: { meId: string }) {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const path = useLocation().pathname
  const threads = useAsync((r) => r.threads(), [meId]).data
  const watched = useMemo(() => (threads ?? []).slice(0, WATCH), [threads])
  const [ring, setRing] = useState<{ offer: Offer; title: string } | null>(null)

  useEffect(() => {
    const offs = watched.map((s) => realtimeSignaling(repo.realtime, s.thread.id).onSignal((sig) => {
      if (sig.threadId !== s.thread.id || sig.from === meId) return
      if (sig.type === 'offer' && !sig.restart) { setRing({ offer: sig, title: s.title }); try { navigator.vibrate?.([300, 200, 300]) } catch { /* 진동 없음 */ } }
      if (sig.type === 'hangup' || sig.type === 'decline') setRing((r) => (r?.offer.threadId === sig.threadId ? null : r))
    }))
    return () => offs.forEach((f) => f())
  }, [watched, repo, meId])
  useEffect(() => { if (!ring) return; const id = setTimeout(() => setRing(null), RING_MS); return () => clearTimeout(id) }, [ring])

  if (!ring || path === `/chat/${ring.offer.threadId}`) return null
  const { offer, title } = ring
  const accept = () => { holdOffer(offer); setRing(null); nav(`/chat/${offer.threadId}`) }
  const decline = () => { declineCall(realtimeSignaling(repo.realtime, offer.threadId), offer.threadId, meId); setRing(null) }
  return (
    <div className="ring-bar" role="alertdialog" aria-live="assertive" data-testid="ring-global">
      <strong>{offer.media === 'video' ? '📹' : '🎤'} {title} · {t('chat.call.incoming')}</strong>
      <button data-testid="ring-accept" onClick={accept}>{t('chat.call.accept')}</button>
      <button data-testid="ring-decline" onClick={decline}>{t('chat.call.decline')}</button>
    </div>
  )
}
