import { describe, expect, it } from 'vitest'
import { contactsOf, facebookOf, intlMobile, kakaoIn, kakaoLink, zaloIn, zaloLink } from './contacts'

const M = '01012345678'
describe('Zalo·카톡 연락(대표 2026-12-24)', () => {
  it('한국·베트남 휴대폰만 나라 번호를 붙임', () => {
    for (const s of ['010-1234-5678', '+82 10 1234 5678', '+82 (0)10-1234-5678', '821012345678']) expect(intlMobile(s), s).toBe('821012345678')
    for (const s of ['0912 345 678', '+84 912 345 678', '84912345678']) expect(intlMobile(s), s).toBe('84912345678')
    for (const s of ['02-123-4567', '031-977-9045', '12345', 'abc', '']) expect(intlMobile(s), s).toBe('')
  })
  it('칸 값: 번호·주소만 받고 다른 주소·글자는 거절', () => {
    expect(zaloLink('0912345678')?.url).toBe('https://zalo.me/84912345678'); expect(zaloLink('https://zalo.me/g/abcd123')).toEqual({ url: 'https://zalo.me/g/abcd123', number: '' })
    for (const s of ['javascript:alert(1)', 'https://evil.com/zalo.me/123456', 'Minh', '']) expect(zaloLink(s), s).toBeNull()
    expect(kakaoLink('viet_job88')).toEqual({ openChat: '', id: 'viet_job88' }); expect(kakaoLink('open.kakao.com/o/sAbC123')?.openChat).toBe('https://open.kakao.com/o/sAbC123')
    for (const s of ['https://evil.com', 'ab', '안녕']) expect(kakaoLink(s), s).toBeNull()
  })
  it('원문의 카톡: 오픈채팅·ID, 카톡으로 연락하라는 글은 그 휴대폰', () => {
    expect(kakaoIn('문의는 오픈채팅 https://open.kakao.com/o/sAbC123 으로')?.openChat).toBe('https://open.kakao.com/o/sAbC123')
    expect(kakaoIn('카톡 ID: viet_job88 로 연락')?.id).toBe('viet_job88'); expect(kakaoIn('Kakao: hanoi2024')?.id).toBe('hanoi2024')
    expect(kakaoIn('카톡으로 연락 주세요 010-1234-5678')).toBeNull(); expect(kakaoIn('(Chỉ nhắn tin qua kakao, ko gọi đt hoặc ntin thường)', M)?.id).toBe(M)
    expect(kakaoIn('liên hệ kkt hoặc sms: 01012345678', M)?.id).toBe(M); expect(kakaoIn('Gửi CV tiếng Hàn vào kakao: 010-1234-5678')?.id).toBe('010-1234-5678')
  })
  it('받지 않는다고 적었거나 말이 없으면 비움(짐작하지 않음)', () => {
    expect(kakaoIn('Không nhận liên hệ qua KakaoTalk, chỉ nhận tin nhắn SMS.', M)).toBeNull(); expect(kakaoIn('카톡 안 받습니다', M)).toBeNull(); expect(zaloIn('Không dùng Zalo', M)).toBeNull()
    expect(contactsOf({ attrs: {}, desc: 'Liên hệ: 010-1234-5678' }, M)).toEqual({ zalo: null, kakao: null })
  })
  it('번호 없는 Facebook 글은 글쓴이 번호가 숫자일 때만 연결', () => {
    expect(facebookOf({ attrs: { fb: '100012345678901' } })).toBe('https://www.facebook.com/profile.php?id=100012345678901')
    for (const fb of [undefined, '', '1&x=', 'https://evil.com', 100012345678901]) expect(facebookOf({ attrs: { fb } })).toBe('')
  })
  it('원문의 Zalo와 올린 사람이 적은 칸(칸이 먼저)', () => {
    expect(zaloIn('Zalo: 0912.345.678')?.url).toBe('https://zalo.me/84912345678'); expect(zaloIn('Nhắn zalo giúp mình', M)?.url).toBe('https://zalo.me/821012345678')
    const c = contactsOf({ attrs: { zalo: '010-9999-8888', kakao: 'abc_12' }, desc: 'Zalo: 0912345678' }); expect(c.zalo?.url).toBe('https://zalo.me/821099998888'); expect(c.kakao?.id).toBe('abc_12')
  })
})
