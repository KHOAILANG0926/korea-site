import { beforeEach, describe, expect, it } from 'vitest'
import { guard, reportError, resetErrorBus, subscribeErrors } from './errorBus'

beforeEach(() => resetErrorBus())
describe('오류 알림 모음', () => {
  it('같은 오류는 2초 안에 한 번만 알린다', () => {
    const got: unknown[] = []; subscribeErrors((e) => got.push(e))
    reportError(new Error('a'), 1000); reportError(new Error('a'), 1500); reportError(new Error('a'), 3500); reportError(new Error('b'), 3600)
    expect(got).toHaveLength(3)
  })
  it('받는 쪽이 터져도 다른 받는 쪽과 앱은 계속된다', () => {
    const got: unknown[] = []; subscribeErrors(() => { throw new Error('boom') }); subscribeErrors((e) => got.push(e))
    expect(() => reportError(new Error('x'))).not.toThrow(); expect(got).toHaveLength(1)
  })
  it('guard는 실패한 약속을 알림으로 보내고 던지지 않는다', async () => {
    const got: unknown[] = []; subscribeErrors((e) => got.push(e))
    expect(await guard(Promise.reject(new Error('f')))).toEqual({ ok: false }); expect(got).toHaveLength(1)
    expect(await guard(Promise.resolve(5))).toEqual({ ok: true, value: 5 })
  })
})
