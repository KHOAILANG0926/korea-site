import type { Signal, Signaling } from './signaling'

// 1:1 통화(WebRTC P2P). 방화벽 뒤에서는 TURN이 필요하다 — VITE_TURN_URL/USER/CRED가 있으면 사용(예: Cloudflare Realtime TURN).
export function iceServers(): RTCIceServer[] {
  const env = import.meta.env as Record<string, string | undefined>
  const list: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
  if (env.VITE_TURN_URL) list.push({ urls: env.VITE_TURN_URL, username: env.VITE_TURN_USER, credential: env.VITE_TURN_CRED })
  return list
}

export type CallState = 'idle' | 'calling' | 'connected' | 'reconnecting' | 'declined' | 'ended' | 'error'

/** 상대가 이 시간 안에 받지 않으면 통화를 끝낸다. */
export const RING_TIMEOUT_MS = 45_000
/** 연결이 끊긴(disconnected) 채 이 시간이 지나면 건 쪽이 연결 경로를 새로 찾는다(ICE 재시작). 그래도 실패(failed)하면 끝낸다. */
export const RECONNECT_MS = 4_000

/** 받는 쪽 거절: 통화 세션 없이 신호만 보낸다(건 쪽 세션이 'declined'로 끝난다). */
export function declineCall(sig: Signaling, threadId: string, me: string) { sig.send({ type: 'decline', threadId, from: me }) }

export class CallSession {
  private closed = false
  private ring: ReturnType<typeof setTimeout> | null = null
  private pc: RTCPeerConnection | null = null
  private local: MediaStream | null = null
  private pending: RTCIceCandidateInit[] = []
  private off: (() => void) | null = null
  private caller = false
  private media: 'voice' | 'video' = 'voice'
  private facing: 'user' | 'environment' = 'user'
  private restarted = false
  private wait: ReturnType<typeof setTimeout> | null = null
  constructor(
    private sig: Signaling, private threadId: string, private me: string,
    private cb: { state: (s: CallState) => void; local: (m: MediaStream) => void; remote: (m: MediaStream) => void },
  ) {}

  private async setup(media: 'voice' | 'video') {
    this.media = media
    this.local = await navigator.mediaDevices.getUserMedia({ audio: true, video: media === 'video' ? { facingMode: this.facing } : false })
    if (this.closed) { this.release(); throw new Error('closed') }
    this.cb.local(this.local)
    const pc = new RTCPeerConnection({ iceServers: iceServers() })
    this.pc = pc
    this.local.getTracks().forEach((t) => pc.addTrack(t, this.local!))
    pc.ontrack = (e) => this.cb.remote(e.streams[0])
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send({ type: 'candidate', threadId: this.threadId, from: this.me, candidate: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState
      if (st === 'connected') { this.clearWait(); this.restarted = false; this.clearRing(); this.cb.state('connected') }
      // 잠깐 끊김(와이파이↔데이터 전환 등): 기다렸다가 건 쪽이 한 번 경로를 새로 찾는다. 실패가 확정되면 한 번 더 시도하고, 그래도 안 되면 끝낸다.
      if (st === 'disconnected') { this.cb.state('reconnecting'); this.clearWait(); this.wait = setTimeout(() => void this.restart(), RECONNECT_MS) }
      if (st === 'failed') {
        if (this.caller) { if (this.restarted) this.fail(); else { this.clearWait(); this.cb.state('reconnecting'); void this.restart() } }
        else { this.clearWait(); this.cb.state('reconnecting'); this.wait = setTimeout(() => this.fail(), RECONNECT_MS * 2) } // 받는 쪽: 건 쪽의 재시작을 잠시 기다린다
      }
    }
    this.off = this.sig.onSignal((s) => { this.onSignal(s).catch(() => undefined) }) // 늦게 온 신호의 실패는 통화를 끊지 않는다
    return pc
  }
  async start(media: 'voice' | 'video') {
    try {
      this.caller = true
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
    if (s.type === 'offer' && s.restart) { // 연결 중 경로 재설정(ICE 재시작): 같은 통화에 다시 답한다
      await this.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp })
      const ans = await this.pc.createAnswer(); await this.pc.setLocalDescription(ans)
      this.sig.send({ type: 'answer', threadId: this.threadId, from: this.me, sdp: ans.sdp ?? '' })
    } else if (s.type === 'decline') { this.end('declined')
    } else if (s.type === 'answer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
      this.clearRing()
      for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c).catch(() => undefined)
    } else if (s.type === 'candidate') {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(s.candidate); else this.pending.push(s.candidate)
    } else if (s.type === 'hangup') this.close(false)
  }
  hangup() { this.close(true) }
  /** 마이크 끄기·켜기(상대에게는 무음) */
  setMuted(muted: boolean) { this.local?.getAudioTracks().forEach((t) => { t.enabled = !muted }) }
  /** 카메라 끄기·켜기(영상 통화) */
  setCamera(on: boolean) { this.local?.getVideoTracks().forEach((t) => { t.enabled = on }) }
  /** 앞·뒤 카메라 바꾸기: 새 카메라 영상으로 보내는 트랙만 바꾼다(통화는 이어짐). 못 바꾸면 false. */
  async switchCamera(): Promise<boolean> {
    if (this.media !== 'video' || !this.pc || !this.local) return false
    const next = this.facing === 'user' ? 'environment' : 'user'
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } })
      const track = cam.getVideoTracks()[0]; if (!track) return false
      const sender = this.pc.getSenders().find((x) => x.track?.kind === 'video')
      await sender?.replaceTrack(track)
      const old = this.local.getVideoTracks()[0]; if (old) { track.enabled = old.enabled; this.local.removeTrack(old); old.stop() }
      this.local.addTrack(track); this.facing = next; this.cb.local(this.local)
      return true
    } catch { return false }
  }
  /** 건 쪽만: 연결 경로를 새로 찾는다(한 번). 받는 쪽은 건 쪽의 재시작 신호를 기다린다. */
  private async restart() {
    if (!this.caller || !this.pc || this.closed || this.restarted) return
    this.restarted = true
    try {
      const offer = await this.pc.createOffer({ iceRestart: true }); await this.pc.setLocalDescription(offer)
      this.sig.send({ type: 'offer', threadId: this.threadId, from: this.me, media: this.media, sdp: offer.sdp ?? '', restart: true })
    } catch { this.fail() }
  }
  private clearWait() { if (this.wait) { clearTimeout(this.wait); this.wait = null } }
  private clearRing() { if (this.ring) { clearTimeout(this.ring); this.ring = null } }
  private release() { this.local?.getTracks().forEach((t) => t.stop()); this.local = null }
  /** 실패: 카메라·마이크와 연결을 정리하고 오류 상태로(켜진 채 남지 않게). */
  private fail() { this.clearWait(); this.clearRing(); this.off?.(); this.off = null; this.pc?.close(); this.pc = null; this.release(); this.closed = true; this.cb.state('error') }
  private close(notify: boolean) {
    if (this.closed) return
    if (notify) this.sig.send({ type: 'hangup', threadId: this.threadId, from: this.me })
    this.end('ended')
  }
  private end(state: 'ended' | 'declined') {
    if (this.closed) return
    this.closed = true; this.clearRing(); this.clearWait()
    this.off?.(); this.off = null; this.pc?.close(); this.release(); this.pc = null
    this.cb.state(state)
  }
}
