import { describe, expect, it } from 'vitest'
import { detectLang } from './detectLang'

describe('보낸 글 언어 고르기', () => {
  it('한글이면 설정과 상관없이 ko', () => { expect(detectLang('안녕하세요 내일 봬요', 'vi')).toBe('ko'); expect(detectLang('OK 알겠어요', 'en')).toBe('ko') })
  it('베트남어 부호가 있으면 vi', () => { expect(detectLang('Chào anh, mai gặp nhé', 'ko')).toBe('vi'); expect(detectLang('Được', 'en')).toBe('vi') })
  it('부호 없는 라틴 글자: 설정이 vi면 vi, 아니면 en', () => {
    expect(detectLang('em oi anh dang o dau', 'vi')).toBe('vi')
    expect(detectLang('see you tomorrow', 'ko')).toBe('en')
    expect(detectLang('see you tomorrow', 'vi')).toBe('vi')
  })
  it('글자가 없으면(이모지·숫자) 설정 언어', () => { expect(detectLang('👍 10:30', 'ko')).toBe('ko'); expect(detectLang('ㅋ', 'vi')).toBe('ko') })
  it('주소·이메일·@이름은 세지 않는다(링크 붙은 한국어 글이 en으로 바뀌지 않게)', () => {
    expect(detectLang('여기 확인해 주세요 https://example.com/very/long/path?query=abc', 'ko')).toBe('ko')
    expect(detectLang('메일 주세요 someone.long@example.com', 'vi')).toBe('ko')
    expect(detectLang('https://example.com', 'vi')).toBe('vi')
  })
})
