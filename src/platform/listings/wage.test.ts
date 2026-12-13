import { describe, expect, it } from 'vitest'
import { currencyOf, toVnd, wageView, type ExchangeRate } from './wage'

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
})
