import { describe, expect, it } from 'vitest'
import { createLocalRealtime, createSupabaseRealtime, emit } from './realtime'
import { resetErrorBus, subscribeErrors } from './errorBus'

const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms))
describe('공통 실시간(로컬 구현)', () => {
  it('보낸 사람 외에게 전달, 주제 분리', async () => {
    const a = createLocalRealtime(); const b = createLocalRealtime(); const got: unknown[] = []; const other: unknown[] = []
    b.on('t1', 'signal', (p) => got.push(p)); b.on('t2', 'signal', (p) => other.push(p)); a.on('t1', 'signal', () => got.push('self'))
    a.send('t1', 'signal', { x: 1 }); await wait()
    expect(got).toEqual([{ x: 1 }]); expect(other).toEqual([])
  })
  it('접속 알림·해제', async () => {
    const a = createLocalRealtime(); const b = createLocalRealtime(); let keys: string[] = []
    b.presence('app', (k) => (keys = k)); const off = a.track('app', 'u1'); await wait()
    expect(keys).toContain('u1'); off(); await wait(); expect(keys).not.toContain('u1')
  })
})

describe('실시간 장애 내성', () => {
  it('받는 쪽 하나가 터져도 나머지는 받고 오류는 알림으로', () => {
    resetErrorBus(); const errs: unknown[] = []; subscribeErrors((e) => errs.push(e)); const got: number[] = []
    emit(new Set([() => { throw new Error('x') }, (p: number) => got.push(p)]), 7)
    expect(got).toEqual([7]); expect(errs).toHaveLength(1)
  })
  it('연결 전 보내기는 대기했다가 붙으면 보내고, 끊겼다 붙으면 접속 표시를 복구한다', () => {
    const sent: unknown[] = []; const tracked: unknown[] = []; let status: (s: string) => void = () => undefined
    const mk = () => { const ch = { on() { return ch }, subscribe(cb: (s: string) => void) { status = cb; return ch }, presenceState: () => ({}),
      send: (m: unknown) => { sent.push(m); return Promise.resolve('ok') }, track: (m: unknown) => { tracked.push(m); return Promise.resolve('ok') }, untrack: () => Promise.resolve('ok') }; return ch }
    const rt = createSupabaseRealtime({ channel: mk } as never)
    rt.send('t', 'signal', { a: 1 }); rt.track('t', 'u1')
    expect(sent).toHaveLength(0)
    status('SUBSCRIBED'); expect(sent).toHaveLength(1); expect(tracked).toEqual([{ key: 'u1' }])
    status('CHANNEL_ERROR'); rt.send('t', 'signal', { b: 2 }); expect(sent).toHaveLength(1)
    status('SUBSCRIBED'); expect(sent).toHaveLength(2); expect(tracked).toHaveLength(2)
  })
  it('연결이 안 붙는 동안 대기열은 100개로 제한', () => {
    const sent: unknown[] = []; const ch = { on() { return ch }, subscribe() { return ch }, presenceState: () => ({}), send: (m: unknown) => { sent.push(m); return Promise.resolve() }, track: () => Promise.resolve(), untrack: () => Promise.resolve() }
    const rt = createSupabaseRealtime({ channel: () => ch } as never)
    for (let i = 0; i < 150; i++) rt.send('t', 'e', i)
    expect(sent).toHaveLength(0)
  })
})
