import { describe, expect, it } from 'vitest'
import { entryOf, retryImport } from './lazyRetry'

describe('화면 불러오기 재시도', () => {
  it('일시적 실패는 다시 시도해 성공한다', async () => {
    let n = 0; const v = await retryImport(async () => { if (++n < 3) throw new Error('net'); return 'ok' }, 3, 1)
    expect(v).toBe('ok'); expect(n).toBe(3)
  })
  it('계속 실패하면 마지막 오류를 던진다', async () => {
    let n = 0; await expect(retryImport(async () => { n++; throw new Error('down') }, 3, 1)).rejects.toThrow('down'); expect(n).toBe(3)
  })
  it('첫 화면 글에서 버전을 읽는다(새 버전이면 이름이 다름)', () => {
    expect(entryOf('<script type="module" crossorigin src="/assets/index-CZmE-_kv.js"></script>')).toBe('/assets/index-CZmE-_kv.js'); expect(entryOf('<p>점검 중</p>')).toBe('')
  })
})
