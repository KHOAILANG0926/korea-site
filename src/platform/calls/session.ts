import type { Signal, Signaling } from './signaling'

// 1:1 통화(WebRTC P2P). 방화벽 뒤에서는 TURN이 필요하다 — VITE_TURN_URL/USER/CRED가 있으면 사용(예: Cloudflare Realtime TURN).
export function iceServers(): RTCIceServer[] {
  const env = import.meta.env as Record<string, string | undefined>
  const list: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
  if (env.VITE_TURN_URL) list.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_CRED })
  return list
}

export type CallState = 'idle' | 'calling' | 'connected' | 'ended' | 'error'

export class CallSession {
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
    this.cb.local(this.local)
    const pc = new RTCPeerConnection({ iceServers: iceServers() })
    this.pc = pc
    this.local.getTracks().forEach((t) => pc.addTrack(t, this.local!))
    pc.ontrack = (e) => this.cb.remote(e.streams[0])
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send({ type: 'candidate', threadId: this.threadId, from: this.me, candidate: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected') this.cb.state('connected'); if (pc.connectionState === 'failed') this.cb.state('error') }
    this.off = this.sig.onSignal((s) => void this.onSignal(s))
    return pc
  }
  async start(media: 'voice' | 'video') {
    try {
      const pc = await this.setup(media); this.cb.state('calling')
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer)
      this.sig.send({ type: 'offer', threadId: this.threadId, from: this.me, media, sdp: offer.sdp ?? '' })
    } catch { this.cb.state('error') }
  }
  async answer(offer: Extract<Signal, { type: 'offer' }>) {
    try {
      const pc = await this.setup(offer.media)
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
      const ans = await pc.createAnswer(); await pc.setLocalDescription(ans)
      this.sig.send({ type: 'answer', threadId: this.threadId, from: this.me, sdp: ans.sdp ?? '' })
      this.cb.state('calling')
    } catch { this.cb.state('error') }
  }
  private async onSignal(s: Signal) {
    if (s.threadId !== this.threadId || s.from === this.me || !this.pc) return
    if (s.type === 'answer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
      for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c)
    } else if (s.type === 'candidate') {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(s.candidate); else this.pending.push(s.candidate)
    } else if (s.type === 'hangup') this.close(false)
  }
  hangup() { this.close(true) }
  private close(notify: boolean) {
    if (notify) this.sig.send({ type: 'hangup', threadId: this.threadId, from: this.me })
    this.off?.(); this.pc?.close(); this.local?.getTracks().forEach((t) => t.stop()); this.pc = null
    this.cb.state('ended')
  }
}
