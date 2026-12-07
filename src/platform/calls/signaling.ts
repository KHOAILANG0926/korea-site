// 통화 신호 전달. 지금은 같은 브라우저 안(BroadcastChannel). 서버 연결 뒤에는 Supabase Realtime으로 같은 인터페이스를 구현한다.
export type Signal =
  | { type: 'offer'; threadId: string; from: string; media: 'voice' | 'video'; sdp: string }
  | { type: 'answer'; threadId: string; from: string; sdp: string }
  | { type: 'candidate'; threadId: string; from: string; candidate: RTCIceCandidateInit }
  | { type: 'hangup'; threadId: string; from: string }

export interface Signaling { send(s: Signal): void; onSignal(fn: (s: Signal) => void): () => void }

export function broadcastSignaling(): Signaling {
  const ch = new BroadcastChannel('gh-calls')
  return {
    send: (s) => ch.postMessage(s),
    onSignal(fn) { const h = (e: MessageEvent<Signal>) => fn(e.data); ch.addEventListener('message', h); return () => ch.removeEventListener('message', h) },
  }
}
