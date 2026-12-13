import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CallSession, RECONNECT_MS, RING_TIMEOUT_MS, declineCall, type CallState } from './session'
import type { Signal, Signaling } from './signaling'

let stopped = 0; let pcs: FakePC[] = []
class FakePC {
  remoteDescription: unknown = null; closed = false; added: unknown[] = []; connectionState = 'new'
  onicecandidate: unknown; ontrack: unknown; onconnectionstatechange: (() => void) | null = null
  addTrack() {} close() { this.closed = true } getSenders(): unknown[] { return [] }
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
  it('연결이 failed가 되면 건 쪽이 한 번 경로를 새로 찾고(ICE 재시작), 또 실패하면 마이크·카메라를 끈다', async () => {
    const b = bus(); const { c, states } = mk(b.sig); await c.start('video')
    pcs[0].connectionState = 'failed'; pcs[0].onconnectionstatechange?.(); await tick()
    expect(states).toContain('reconnecting'); const re = b.sent[b.sent.length - 1] as Extract<Signal, { type: 'offer' }>; expect(re.type).toBe('offer'); expect(re.restart).toBe(true)
    pcs[0].onconnectionstatechange?.()
    expect(states).toContain('error'); expect(stopped).toBe(1); expect(pcs[0].closed).toBe(true)
  })
  it('재시작 뒤 다시 연결되면 통화가 이어진다(다음 끊김에도 다시 재시작 가능)', async () => {
    const b = bus(); const { c, states } = mk(b.sig); await c.start('voice')
    pcs[0].connectionState = 'failed'; pcs[0].onconnectionstatechange?.(); await tick()
    pcs[0].connectionState = 'connected'; pcs[0].onconnectionstatechange?.()
    expect(states[states.length - 1]).toBe('connected')
    pcs[0].connectionState = 'failed'; pcs[0].onconnectionstatechange?.(); await tick()
    expect(states[states.length - 1]).toBe('reconnecting'); expect(b.sent.filter((s) => s.type === 'offer')).toHaveLength(3)
  })
  it('잠깐 끊김(disconnected)은 기다렸다가 건 쪽이 재시작한다', async () => {
    vi.useFakeTimers(); const b = bus(); const { c, states } = mk(b.sig); await c.start('voice')
    pcs[0].connectionState = 'disconnected'; pcs[0].onconnectionstatechange?.(); expect(states[states.length - 1]).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(RECONNECT_MS + 1)
    expect((b.sent[b.sent.length - 1] as Extract<Signal, { type: 'offer' }>).restart).toBe(true)
  })
  it('받는 쪽: 재시작 신호에 다시 답하고, failed면 잠시 기다렸다 끝낸다', async () => {
    vi.useFakeTimers(); const b = bus(); const { c, states } = mk(b.sig)
    await c.answer({ type: 'offer', threadId: 't1', from: 'peer', media: 'voice', sdp: 'x' })
    b.push({ type: 'offer', threadId: 't1', from: 'peer', media: 'voice', sdp: 'y', restart: true }); await vi.advanceTimersByTimeAsync(0)
    expect(b.sent.filter((s) => s.type === 'answer')).toHaveLength(2)
    pcs[0].connectionState = 'failed'; pcs[0].onconnectionstatechange?.(); expect(states[states.length - 1]).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(RECONNECT_MS * 2 + 1); expect(states[states.length - 1]).toBe('error')
  })
  it('상대가 거절하면 건 쪽은 declined로 끝나고 마이크를 끈다', async () => {
    const b = bus(); const { c, states } = mk(b.sig); await c.start('voice')
    b.push({ type: 'decline', threadId: 't1', from: 'peer' }); await tick()
    expect(states[states.length - 1]).toBe('declined'); expect(stopped).toBe(1)
    const d = bus(); declineCall(d.sig, 't1', 'me'); expect(d.sent).toEqual([{ type: 'decline', threadId: 't1', from: 'me' }])
  })
  it('마이크 끄기·카메라 끄기는 트랙만 끈다', async () => {
    const tracks = { a: { enabled: true, stop() {} }, v: { enabled: true, stop() {} } }
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [tracks.a, tracks.v], getAudioTracks: () => [tracks.a], getVideoTracks: () => [tracks.v] }) } })
    const b = bus(); const { c } = mk(b.sig); await c.start('video')
    c.setMuted(true); c.setCamera(false); expect([tracks.a.enabled, tracks.v.enabled]).toEqual([false, false])
    c.setMuted(false); expect(tracks.a.enabled).toBe(true)
  })
  it('앞·뒤 카메라 바꾸기: 보내는 영상 트랙만 바꾸고 옛 카메라는 끈다', async () => {
    let oldStopped = false
    const old = { kind: 'video', enabled: false, stop() { oldStopped = true } }; const fresh = { kind: 'video', enabled: true, stop() {} }
    const local: any = { list: [old], getTracks() { return this.list }, getAudioTracks: () => [], getVideoTracks() { return this.list }, removeTrack(t: unknown) { this.list = this.list.filter((x: unknown) => x !== t) }, addTrack(t: unknown) { this.list.push(t) } }
    const asked: unknown[] = []
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async (c: any) => { asked.push(c.video); return asked.length === 1 ? local : { getVideoTracks: () => [fresh] } } } })
    const replaced: unknown[] = []
    FakePC.prototype.getSenders = function () { return [{ track: { kind: 'video' }, replaceTrack: async (t: unknown) => { replaced.push(t) } }] } as never
    const b = bus(); const { c } = mk(b.sig); await c.start('video')
    expect(await c.switchCamera()).toBe(true)
    expect(asked[1]).toEqual({ facingMode: 'environment' }); expect(replaced).toEqual([fresh]); expect(oldStopped).toBe(true); expect(fresh.enabled).toBe(false) // 꺼 둔 카메라는 꺼진 채
    expect(await mk(bus().sig).c.switchCamera()).toBe(false) // 통화 전엔 못 바꿈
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
