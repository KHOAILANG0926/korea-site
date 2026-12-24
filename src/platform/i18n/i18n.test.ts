import { describe, expect, it } from 'vitest'
import { MESSAGES, LANGS } from './messages'
import { DEFAULT_SETTINGS, translate } from './index'

describe('i18n', () => {
  it('vi·en은 ko의 모든 글자 칸을 채운다(빠지면 한국어로 대신 보이므로 막는다)', () => {
    const keys = Object.keys(MESSAGES.ko)
    for (const l of LANGS) for (const k of keys) if (l !== 'ko' && k !== 'app.name') expect(MESSAGES[l][k as keyof typeof MESSAGES.ko], `${l}:${k}`).toBeTruthy()
  })
  it('처음 화면은 휴대폰 언어와 상관없이 베트남어(대표 2026-12-24)', () => {
    expect(DEFAULT_SETTINGS).toEqual({ language: 'vi', country: 'VN' })
  })
  it('칸이 없으면 영어→한국어 순으로 대신하고 값을 끼워 넣는다', () => {
    expect(translate('vi', 'nav.home')).toBe('Trang chủ')
    expect(translate('en', 'app.name')).toBe('Global Hub (가칭)')
  })
})
