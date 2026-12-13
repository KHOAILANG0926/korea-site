import type { Signal } from './signaling'

type Offer = Extract<Signal, { type: 'offer' }>
/** 다른 화면에서 "받기"를 누른 통화 제안. 대화방 화면(CallPanel)이 열리면 한 번 꺼내 바로 받는다. */
const pending = new Map<string, { offer: Offer; at: number }>()
const FRESH_MS = 30_000
export function holdOffer(offer: Offer) { pending.set(offer.threadId, { offer, at: Date.now() }) }
export function takeOffer(threadId: string, now = Date.now()): Offer | null {
  const p = pending.get(threadId); pending.delete(threadId)
  return p && now - p.at < FRESH_MS ? p.offer : null
}
