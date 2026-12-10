import { describe, expect, it } from 'vitest'
import { dialFor, joinPhone, passwordStrength, splitPhone } from './rules'

describe('회원 입력 규칙', () => {
  it('비밀번호 강도', () => { expect(passwordStrength('abc')).toBe(0); expect(passwordStrength('abcdef')).toBe(1); expect(passwordStrength('Abcdef12')).toBeGreaterThanOrEqual(2); expect(passwordStrength('Abcdefgh12!x')).toBe(3) })
  it('전화번호 합치기·나누기', () => {
    expect(joinPhone('+82', '010-1234-5678')).toBe('+82 1012345678'); expect(joinPhone('+84', '0912 345 678')).toBe('+84 912345678')
    expect(joinPhone('+82', '')).toBe(''); expect(joinPhone('+82', '123')).toBeNull(); expect(joinPhone('+82', '1'.repeat(15))).toBeNull()
    expect(splitPhone('+84 912345678', '+82')).toEqual({ dial: '+84', local: '912345678' }); expect(splitPhone('010-1', '+82')).toEqual({ dial: '+82', local: '0101' }); expect(dialFor('VN')).toBe('+84')
  })
})
