import { describe, expect, it } from 'vitest'
import { showValue, sourceFacts } from './adminView'

describe('관리자 화면 글자', () => {
  it('이력 값: 빈 값은 —, 긴 글은 줄임, 객체는 글자로', () => {
    expect(showValue(null)).toBe('—'); expect(showValue('')).toBe('—'); expect(showValue('가'.repeat(100), 5)).toBe('가가가가가…'); expect(showValue({ reason: 'x' })).toBe('{"reason":"x"}'); expect(showValue(false)).toBe('false')
  })
  it('수집원 칸: 출처·번호·수집 시각·신뢰도·지원 방법(원문 주소 없음)', () => {
    expect(sourceFacts({ source: 'work24', source_id: 'K1', collected_at: '2026-12-14T00:00:00Z', trust: { level: 'high' }, apply: { method: 'phone', channels: ['tel'] }, url: 'https://x' }))
      .toEqual([['source', 'work24'], ['source_id', 'K1'], ['collected_at', '2026-12-14T00:00:00Z'], ['trust', 'high'], ['apply', 'phone, tel']])
  })
})
