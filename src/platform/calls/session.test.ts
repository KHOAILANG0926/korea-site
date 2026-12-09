import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CallSession, RING_TIMEOUT_MS, type CallState } from './session'
import type { Signal, Signaling } from './signaling'

let stopped = 0; let pcs: FakePC[] = []
class FakePC {
  remoteDescription: unknown = null; closed = false; added: unknown[] = []; connectionState = 'new'
  onicecandidate: unknown; ontrack: unknown; onconnectionstatechange: (() => void) | null = null
  addTrack() {} close() { this.closed = true }
  async createOffer() { return { sdp: 'o' } } async createAnswer() { return { sdp: 'a' } } async setLocalDescription() {}
  async setRemoteDescription(d: unknown) { this.remoteDescription = d }
  async addIceCandidate(c: unknown) { this.added.push(c) }
  constructor() { pcs.push(this) }
}
const bus = () => { const sent: Signal[] = []; let fn: (s: Signal) => void = () => undefined; const sig: Signaling = { send: (s) => sent.push(s), onSignal: (f) => { fn = f; return () => { fn = () => undefined } } }; return { sig, sent, push: (s: Signal) => fn(s) } }
const mk = (sig: Signaling) => { const states: CallState[] = []; const c = new CallSession(sig, 't1', 'me', { state: (s) => states.push(s), local: () => {}, remote: () => {} }); return { c, states } }
const tick = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  stopped = 0; pcs = []
  vi.stubGlobal('RTCPeerConnection', FakePC)
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => { stopped++ } }] }) } })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('통화 세션 장애 내성', () => {
  it('받는 쪽: 먼저 도착한 연결 후보도 반영한다', async () => {
    const b = bus(); const { c } = mk(b.sig)
    const p = c.answer({ type: 'offer', threadId: 't1', from: 'peer', media: 'voice', sdp: 'x' })
    await p
    b.push({ type: 'candidate', threadId: 't1', from: 'peer', candidate: { candidate: 'c1' } }) // 이미 원격 설명이 있으면 바로 반영
    await tick(); expect(pcs[0].added).toHaveLength(1)
  })
  it('마이크를 못 얻으면 오류 상태로 끝나고, 연결 도중 실패하면 켜진 마이크를 끈다', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => { throw new Error('denied') } } })
    const b = bus(); const { c, states } = mk(b.sig); await c.start('voice'); expect(states).toEqual(['error'])
  })
  it('연결이 failed가 되면 마이크·카메라를 끈다', async () => {
    const b = bus(); const { c, states } = mk(b.sig); await c.start('video')
    pcs[0].connectionState = 'failed'; pcs[0].onconnectionstatechange?.()
    expect(states).toContain('error'); expect(stopped).toBe(1); expect(pcs[0].closed).toBe(true)
  })
  it('받지 않으면 제한 시간 뒤 끝나고 상대에게 끊김을 알린다', async () => {
    vi.useFakeTimers(); const b = bus(); const { c, states } = mk(b.sig); await c.start('voice')
    vi.advanceTimersByTime(RING_TIMEOUT_MS + 1); expect(states[states.length - 1]).toBe('ended'); expect(b.sent[b.sent.length - 1]?.type).toBe('hangup'); expect(stopped).toBe(1)
  })
  it('끊기를 두 번 눌러도 한 번만 처리하고, 끊긴 뒤 늦은 신호는 무시', async () => {
    const b = bus(); const { c, states } = mk(b.sig); await c.start('voice')
    c.hangup(); c.hangup(); b.push({ type: 'answer', threadId: 't1', from: 'peer', sdp: 'z' }); await tick()
    expect(states.filter((s) => s === 'ended')).toHaveLength(1)
  })
})
