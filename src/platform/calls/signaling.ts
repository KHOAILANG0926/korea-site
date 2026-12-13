import { threadTopic, type Realtime } from '../data/realtime'

export type Signal =
  | { type: 'offer'; threadId: string; from: string; media: 'voice' | 'video'; sdp: string; restart?: boolean }
  | { type: 'answer'; threadId: string; from: string; sdp: string }
  | { type: 'candidate'; threadId: string; from: string; candidate: RTCIceCandidateInit }
  | { type: 'hangup'; threadId: string; from: string }
  | { type: 'decline'; threadId: string; from: string }

export interface Signaling { send(s: Signal): void; onSignal(fn: (s: Signal) => void): () => void }

/** 통화 신호는 공통 실시간 연결(platform/data/realtime)로 보낸다. 대화방 하나 = 주제 하나. */
export function realtimeSignaling(rt: Realtime, threadId: string): Signaling {
  const topic = threadTopic(threadId)
  return { send: (s) => rt.send(topic, 'signal', s), onSignal: (fn) => rt.on(topic, 'signal', fn) }
}
