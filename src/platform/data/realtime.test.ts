import { describe, expect, it } from 'vitest'
import { createLocalRealtime } from './realtime'

const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms))
describe('공통 실시간(로컬 구현)', () => {
  it('보낸 사람 외에게 전달, 주제 분리', async () => {
    const a = createLocalRealtime(); const b = createLocalRealtime(); const got: unknown[] = []; const other: unknown[] = []
    b.on('t1', 'signal', (p) => got.push(p)); b.on('t2', 'signal', (p) => other.push(p)); a.on('t1', 'signal', (p) => got.push('self'))
    a.send('t1', 'signal', { x: 1 }); await wait()
    expect(got).toEqual([{ x: 1 }]); expect(other).toEqual([])
  })
  it('접속 알림·해제', async () => {
    const a = createLocalRealtime(); const b = createLocalRealtime(); let keys: string[] = []
    b.presence('app', (k) => (keys = k)); const off = a.track('app', 'u1'); await wait()
    expect(keys).toContain('u1'); off(); await wait(); expect(keys).not.toContain('u1')
  })
})
