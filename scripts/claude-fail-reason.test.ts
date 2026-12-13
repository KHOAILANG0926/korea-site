import { describe, expect, it } from 'vitest'
import { failReason } from './claude-fail-reason.mjs'

describe('Claude 실행 실패 원인 한 줄', () => {
  it('마지막 결과 글을 보여 준다', () => {
    expect(failReason([{ type: 'system' }, { type: 'result', subtype: 'success', is_error: true, result: 'Credit balance is too low' }])).toBe('Credit balance is too low')
  })
  it('비밀값처럼 보이는 문자열을 가린다', () => {
    const r = failReason([{ type: 'result', result: 'key sk-ant-api03-abcDEF_123 token ghp_abcdefghijklmnop Bearer xyz.abc AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }])
    expect(r).not.toMatch(/sk-ant|ghp_|xyz\.abc|A{32}/)
    expect(r).toContain('[가림]')
  })
  it('워크플로 명령으로 해석될 글·줄바꿈을 없앤다', () => {
    const r = failReason([{ type: 'result', result: 'x\n::add-mask::y\n::error::z' }])
    expect(r).not.toContain('::'); expect(r).not.toContain('\n')
  })
  it('기록이 없으면 기록 없음, 300자로 자른다', () => {
    expect(failReason(null)).toBe('기록 없음')
    expect(failReason([{ type: 'result', result: '가'.repeat(500) }]).length).toBe(300)
  })
})
