import { describe, expect, it } from 'vitest'
import { holdOffer, takeOffer } from './ring'

const offer = (threadId: string) => ({ type: 'offer' as const, threadId, from: 'a', media: 'voice' as const, sdp: 'x' })
describe('다른 화면에서 받은 통화 넘기기', () => {
  it('받기를 누른 제안은 그 대화방에서 한 번만 꺼낸다', () => {
    holdOffer(offer('t1'))
    expect(takeOffer('t2')).toBeNull()
    expect(takeOffer('t1')?.threadId).toBe('t1')
    expect(takeOffer('t1')).toBeNull()
  })
  it('오래된 제안(30초 넘음)은 버린다', () => {
    holdOffer(offer('t3'))
    expect(takeOffer('t3', Date.now() + 31_000)).toBeNull()
  })
})
