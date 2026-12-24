import { describe, expect, it } from 'vitest'
import { placeShort, placeText, romanWord } from './placeName'

describe('역·동네 이름 로마자', () => {
  it('공식 역 이름 표기와 같은 소리 규칙', () => {
    const real = { 논현: 'Nonhyeon', 삼성: 'Samseong', 잠실: 'Jamsil', 길음: 'Gireum', 선릉: 'Seolleung', 신림: 'Sillim', 종로: 'Jongno', 왕십리: 'Wangsimni', 독립문: 'Dongnimmun', 낙성대: 'Nakseongdae', 합정: 'Hapjeong', 강남: 'Gangnam', 청량리: 'Cheongnyangni', 을지로: 'Euljiro', 압구정: 'Apgujeong' }
    for (const [ko, en] of Object.entries(real)) expect(romanWord(ko), ko).toBe(en)
  })
  it('역·동네는 로마자 뒤에 한글, 한국어 화면은 그대로', () => {
    expect(placeText('논현역', 'vi')).toBe('ga Nonhyeon (논현역)'); expect(placeText('논현역', 'en')).toBe('Nonhyeon Station (논현역)'); expect(placeText('논현역', 'ko')).toBe('논현역')
    expect(placeText('정부과천청사', 'vi')).toBe('Jeongbu Gwacheon Cheongsa (정부과천청사)'); expect(placeText('호매실동', 'vi')).toBe('Homaesil-dong (호매실동)')
    expect(placeText('주안-인천', 'vi')).toBe('Juan-Incheon (주안-인천)'); expect(placeText('Gangnam', 'vi')).toBe('Gangnam'); expect(placeText('', 'vi')).toBe('')
  })
  it('주소', () => {
    expect(placeText('경기 광명시 소하로109번길 14 1층', 'vi')).toBe('Gyeonggi Gwangmyeong-si Soha-ro 109beon-gil 14 tầng 1 (경기 광명시 소하로109번길 14 1층)')
    expect(placeText('서울특별시 종로구 종로 1', 'en')).toBe('Seoul Jongno-gu Jongno 1 (서울특별시 종로구 종로 1)'); expect(placeText('성남시 분당구 정자일로 135 D동', 'vi')).toBe('Seongnam-si Bundang-gu Jeongjail-ro 135 tòa D (성남시 분당구 정자일로 135 D동)')
  })
  it('제목은 시·군·구까지만', () => { expect(placeShort('서울시 강남구 도곡동 955', 'vi')).toBe('Seoul Gangnam-gu (서울시 강남구)'); expect(placeShort('경기 화성시', 'vi')).toBe('Gyeonggi Hwaseong-si (경기 화성시)'); expect(placeShort('서울시 강남구 도곡동 955', 'ko')).toBe('서울시 강남구 도곡동 955') })
})
