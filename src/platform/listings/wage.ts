/** 급여 환산: 원래 급여(등록 나라 통화)와 베트남 동 환산 금액을 함께 보인다. 환율은 서버가 하루 한 번 저장한 값(exchange_rates, api/rates-refresh.js)만 쓴다. */
import type { ExchangeRate, Listing } from '../data/types'
export type { ExchangeRate }
/** 급여 칸 이름(상세 화면은 이 둘을 한 줄로 보인다) */
export const WAGE_KEYS: readonly string[] = ['wage', 'wageUnit']
export const WAGE_UNITS = ['hour', 'day', 'month', 'year'] as const
export type WageUnit = (typeof WAGE_UNITS)[number]

const BY_COUNTRY: Record<string, string> = { KR: 'KRW', VN: 'VND', JP: 'JPY', CN: 'CNY', US: 'USD', TH: 'THB', PH: 'PHP', ID: 'IDR', MN: 'MNT', UZ: 'UZS' }
/** 등록물 나라의 통화(나라 미지정은 한국 원 — 이 사이트 등록물의 기본 나라). */
export const currencyOf = (country: string) => BY_COUNTRY[country] ?? 'KRW'

export function formatMoney(amount: number, currency: string, locale: string): string {
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount) } catch { return `${Math.round(amount)} ${currency}` }
}

/** 동 환산: 1,000동 단위로 반올림. 환율이 없거나 이상하면 null(환산을 보이지 않음). */
export function toVnd(amount: number, rate: ExchangeRate | undefined): number | null {
  if (!rate || !(rate.vndPerUnit > 0) || !Number.isFinite(amount) || amount <= 0) return null
  return Math.round((amount * rate.vndPerUnit) / 1000) * 1000
}

export interface WageView { original: string; vnd: string | null; unit: WageUnit | null; rateDate: number | null }
/** 등록물의 급여 칸(wage·wageUnit)을 보여 줄 글로 만든다. 급여가 없으면 null. 원래 통화가 동이면 환산하지 않는다. */
export function wageView(l: Pick<Listing, 'attrs' | 'country'>, rates: ExchangeRate[], locale: string): WageView | null {
  const amount = Number(l.attrs.wage); if (!Number.isFinite(amount) || amount <= 0) return null
  const cur = currencyOf(l.country); const u = String(l.attrs.wageUnit ?? '')
  const unit = (WAGE_UNITS as readonly string[]).includes(u) ? (u as WageUnit) : null
  const rate = cur === 'VND' ? undefined : rates.find((r) => r.currency === cur)
  const vnd = toVnd(amount, rate)
  return { original: formatMoney(amount, cur, locale), vnd: vnd === null ? null : formatMoney(vnd, 'VND', locale), unit, rateDate: vnd === null || !rate ? null : rate.updatedAt }
}
