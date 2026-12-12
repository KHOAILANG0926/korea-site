import { describe, expect, it, vi } from 'vitest'
import { BUSY_TRIES, BUSY_WAIT_MS, pollWhileBusy } from '../src/platform/data/translateWait'

describe('번역 대기', () => {
  it('총 대기시간이 서버 AI 제한시간(25초)보다 길다', () => { expect((BUSY_TRIES - 1) * BUSY_WAIT_MS).toBeGreaterThan(25000) })
  it('진행 중이다가 저장되면 그 결과를 받는다', async () => {
    let n = 0; const sleep = vi.fn(async () => undefined)
    expect(await pollWhileBusy(async () => ({ busy: ++n < 4, value: '저장됨' }), sleep)).toBe('저장됨'); expect(sleep).toHaveBeenCalledTimes(3)
  })
  it('끝까지 진행 중이면 undefined, 마지막 뒤에는 기다리지 않는다', async () => {
    const sleep = vi.fn(async () => undefined)
    expect(await pollWhileBusy(async () => ({ busy: true, value: 'x' }), sleep)).toBeUndefined(); expect(sleep).toHaveBeenCalledTimes(BUSY_TRIES - 1)
  })
})
