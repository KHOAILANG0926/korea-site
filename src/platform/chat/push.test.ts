import { describe, expect, it } from 'vitest'
import { keyBytes, pushState } from './push'

describe('push', () => {
  it('공개 열쇠(base64url)를 바이트로 바꾼다', () => {
    expect(Array.from(keyBytes('AQID_-8'))).toEqual([1, 2, 3, 255, 239])
  })
  it('서버 열쇠가 없거나 브라우저가 못 하면 unsupported(단추 숨김)', async () => {
    expect(await pushState({} as never)).toBe('unsupported')
    expect(await pushState({ pushKey: async () => null } as never)).toBe('unsupported')
  })
})
