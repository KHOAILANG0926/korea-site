import { describe, expect, it } from 'vitest'
import { krText } from './krTerms'

describe('공공 공고의 정해진 말을 화면 언어로', () => {
  it('급여: 단위·금액(만원 → 숫자)·범위·이상', () => {
    expect(krText('월급 250만원 이상', 'vi')).toBe('Lương tháng từ 2.500.000 won')
    expect(krText('시급 10,320원 ~ 11,000원', 'vi')).toBe('Lương giờ 10.320 ~ 11.000 won')
    expect(krText('월급 228만원 ~ 228만원', 'en')).toBe('Monthly 2,280,000 won')
    expect(krText('연봉 3,200만원 ~ 3,300만원', 'en')).toBe('Yearly 32,000,000 ~ 33,000,000 won')
  })
  it('근무요일·인원·지역·목록', () => {
    expect(krText('주 5일 근무', 'vi')).toBe('5 ngày/tuần'); expect(krText('3명', 'vi')).toBe('3 người'); expect(krText('경기', 'vi')).toBe('Gyeonggi')
    expect(krText('서류, 면접', 'vi')).toBe('Hồ sơ, Phỏng vấn'); expect(krText('차량소지자,운전면허증', 'vi')).toBe('Có xe riêng, Có bằng lái xe')
  })
  it('모르는 말이 섞이면 원문 그대로, 한국어 화면은 항상 원문', () => {
    expect(krText('서류, 실기시험', 'vi')).toBe('서류, 실기시험'); expect(krText('월급 협의', 'vi')).toBe('월급 협의'); expect(krText('월 250~300만원', 'vi')).toBe('월 250~300만원')
    expect(krText('월급 250만원 이상', 'ko')).toBe('월급 250만원 이상'); expect(krText('', 'vi')).toBe('')
  })
})
