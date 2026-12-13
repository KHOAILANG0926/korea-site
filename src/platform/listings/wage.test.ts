import { describe, expect, it } from 'vitest'
import { currencyOf, toVnd, wageView, wonFromText, type ExchangeRate } from './wage'

const krw: ExchangeRate = { currency: 'KRW', vndPerUnit: 18.5, source: 'admin', updatedAt: Date.UTC(2026, 11, 1) }

describe('급여 환산', () => {
  it('나라 → 통화, 미지정은 원', () => { expect(currencyOf('JP')).toBe('JPY'); expect(currencyOf('')).toBe('KRW') })
  it('동 환산은 1,000동 단위', () => { expect(toVnd(10030, krw)).toBe(186000) })
  it('환율이 없으면 환산 없음(원래 급여만)', () => {
    const v = wageView({ attrs: { wage: 10030, wageUnit: 'hour' }, country: 'KR' }, [], 'ko')
    expect(v?.original).toContain('10,030'); expect(v?.vnd).toBeNull(); expect(v?.unit).toBe('hour')
  })
  it('환율이 있으면 원래 급여와 동을 함께', () => {
    const v = wageView({ attrs: { wage: 2500000, wageUnit: 'month' }, country: 'KR' }, [krw], 'ko')
    expect(v?.original).toContain('2,500,000'); expect(v?.vnd).toContain('46,250,000'); expect(v?.rateDate).toBe(krw.updatedAt)
  })
  it('원래 통화가 동이면 환산하지 않는다', () => { expect(wageView({ attrs: { wage: 9000000 }, country: 'VN' }, [krw], 'vi')?.vnd).toBeNull() })
  it('급여가 없거나 0이면 null', () => { expect(wageView({ attrs: {}, country: 'KR' }, [krw], 'ko')).toBeNull(); expect(wageView({ attrs: { wage: 0 }, country: 'KR' }, [krw], 'ko')).toBeNull() })
  it('알 수 없는 단위는 단위 없음', () => { expect(wageView({ attrs: { wage: 1, wageUnit: 'x' }, country: 'KR' }, [], 'ko')?.unit).toBeNull() })

  describe('급여 글(외부 수집 공고) — 숫자만 환산·범위 원문유지(대표 2026-12-13)', () => {
    it('금액 하나는 읽는다(이상·이하·단위 글자는 원문에 남음)', () => {
      expect(wonFromText('시급 13,000원 이상')).toBe(13000); expect(wonFromText('월 250만원')).toBe(2500000)
      expect(wonFromText('연봉 3,000만원')).toBe(30000000); expect(wonFromText('일급 120000원')).toBe(120000); expect(wonFromText('1.5만원')).toBe(15000)
    })
    it('범위·숫자 여럿·금액 없음은 읽지 않는다', () => {
      for (const t of ['월 250~300만원', '시급 10,000 - 12,000원', '200만원부터', '1만 2천원', '시급 10,030원(2026년 최저임금)', '회사내규에 따름', '면접 후 결정', '월 250만', '']) expect(wonFromText(t), t).toBeNull()
    })
    it('급여 칸이 없으면 급여 글을 원문 그대로 + 금액 하나면 동 환산', () => {
      const v = wageView({ attrs: {}, country: 'KR' }, [krw], 'ko', ' 시급 13,000원 이상 ')
      expect(v).toMatchObject({ original: '시급 13,000원 이상', unit: null, rateDate: krw.updatedAt }); expect(v?.vnd).toContain('241,000')
    })
    it('범위는 원문만(환산 없음), 환율 없으면 원문만, 동 나라는 환산 없음', () => {
      expect(wageView({ attrs: {}, country: 'KR' }, [krw], 'ko', '월 250~300만원')).toMatchObject({ original: '월 250~300만원', vnd: null, rateDate: null })
      expect(wageView({ attrs: {}, country: 'KR' }, [], 'ko', '월 250만원')?.vnd).toBeNull()
      expect(wageView({ attrs: {}, country: 'VN' }, [krw], 'vi', '250만원')?.vnd).toBeNull()
    })
    it('급여 칸이 있으면 글보다 칸이 먼저, 글도 칸도 없으면 null', () => {
      expect(wageView({ attrs: { wage: 2500000, wageUnit: 'month' }, country: 'KR' }, [krw], 'ko', '시급 1원')?.original).toContain('2,500,000')
      expect(wageView({ attrs: {}, country: 'KR' }, [krw], 'ko', '  ')).toBeNull(); expect(wageView({ attrs: {}, country: 'KR' }, [krw], 'ko')).toBeNull()
    })
  })
})
