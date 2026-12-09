import type { Signal, Signaling } from './signaling'

// 1:1 통화(WebRTC P2P). 방화벽 뒤에서는 TURN이 필요하다 — VITE_TURN_URL/USER/CRED가 있으면 사용(예: Cloudflare Realtime TURN).
export function iceServers(): RTCIceServer[] {
  const env = import.meta.env as Record<string, string | undefined>
  const list: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
  if (env.VITE_TURN_URL) list.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_CRED })
  return list
}

export type CallState = 'idle' | 'calling' | 'connected' | 'ended' | 'error'

/** 상대가 이 시간 안에 받지 않으면 통화를 끝낸다. */
export const RING_TIMEOUT_MS = 45_000

export class CallSession {
  private closed = false
  private ring: ReturnType<typeof setTimeout> | null = null
  private pc: RTCPeerConnection | null = null
  private local: MediaStream | null = null
  private pending: RTCIceCandidateInit[] = []
  private off: (() => void) | null = null
  constructor(
    private sig: Signaling, private threadId: string, private me: string,
    private cb: { state: (s: CallState) => void; local: (m: MediaStream) => void; remote: (m: MediaStream) => void },
  ) {}

  private async setup(media: 'voice' | 'video') {
    this.local = await navigator.mediaDevices.getUserMedia({ audio: true, video: media === 'video' })
    if (this.closed) { this.release(); throw new Error('closed') }
    this.cb.local(this.local)
    const pc = new RTCPeerConnection({ iceServers: iceServers() })
    this.pc = pc
    this.local.getTracks().forEach((t) => pc.addTrack(t, this.local!))
    pc.ontrack = (e) => this.cb.remote(e.streams[0])
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send({ type: 'candidate', threadId: this.threadId, from: this.me, candidate: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { this.clearRing(); this.cb.state('connected') }
      if (pc.connectionState === 'failed') { this.fail() }
    }
    this.off = this.sig.onSignal((s) => { this.onSignal(s).catch(() => undefined) }) // 늦게 온 신호의 실패는 통화를 끊지 않는다
    return pc
  }
  async start(media: 'voice' | 'video') {
    try {
      const pc = await this.setup(media); this.cb.state('calling')
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer)
      this.sig.send({ type: 'offer', threadId: this.threadId, from: this.me, media, sdp: offer.sdp ?? '' })
      this.ring = setTimeout(() => this.close(true), RING_TIMEOUT_MS)
    } catch { this.fail() }
  }
  async answer(offer: Extract<Signal, { type: 'offer' }>) {
    try {
      const pc = await this.setup(offer.media)
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
      for (const c of this.pending.splice(0)) await pc.addIceCandidate(c).catch(() => undefined) // 먼저 도착한 연결 후보를 이제 반영
      const ans = await pc.createAnswer(); await pc.setLocalDescription(ans)
      this.sig.send({ type: 'answer', threadId: this.threadId, from: this.me, sdp: ans.sdp ?? '' })
      this.cb.state('calling')
    } catch { this.fail() }
  }
  private async onSignal(s: Signal) {
    if (s.threadId !== this.threadId || s.from === this.me || !this.pc) return
    if (s.type === 'answer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
      this.clearRing()
      for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c).catch(() => undefined)
    } else if (s.type === 'candidate') {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(s.candidate); else this.pending.push(s.candidate)
    } else if (s.type === 'hangup') this.close(false)
  }
  hangup() { this.close(true) }
  private clearRing() { if (this.ring) { clearTimeout(this.ring); this.ring = null } }
  private release() { this.local?.getTracks().forEach((t) => t.stop()); this.local = null }
  /** 실패: 카메라·마이크와 연결을 정리하고 오류 상태로(켜진 채 남지 않게). */
  private fail() { this.clearRing(); this.off?.(); this.off = null; this.pc?.close(); this.pc = null; this.release(); this.closed = true; this.cb.state('error') }
  private close(notify: boolean) {
    if (this.closed) return
    this.closed = true; this.clearRing()
    if (notify) this.sig.send({ type: 'hangup', threadId: this.threadId, from: this.me })
    this.off?.(); this.off = null; this.pc?.close(); this.release(); this.pc = null
    this.cb.state('ended')
  }
}
