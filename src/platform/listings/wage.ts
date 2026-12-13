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

/** 원(₩) 급여 글에서 금액 하나를 읽는다(대표 2026-12-13 "숫자만 환산·범위 원문유지"). 예: `시급 13,000원 이상` → 13000, `월 250만원` → 2500000.
 *  숫자가 정확히 하나이고 '원'으로 끝나는 금액일 때만 읽는다. 범위(~·-·부터·까지)·숫자 여럿·금액 없음은 null(원문만 보임). */
export function wonFromText(text: string): number | null {
  const s = String(text ?? '')
  if ((s.match(/\d[\d,.]*/g) ?? []).length !== 1 || /[~∼〜]|부터|까지|\d\s*-\s*\d/.test(s)) return null
  const m = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(만|천)?\s*원/.exec(s); if (!m) return null
  const v = Number(m[1].replace(/,/g, '')) * (m[2] === '만' ? 1e4 : m[2] === '천' ? 1e3 : 1)
  return Number.isFinite(v) && v > 0 ? v : null
}

/** 등록물의 급여 칸(wage·wageUnit)을 보여 줄 글로 만든다. 원래 통화가 동이면 환산하지 않는다.
 *  급여 칸이 없으면 급여 글(text — 외부 수집 공고의 `시급 13,000원 이상` 등)을 원문 그대로 보이고, 금액이 하나면 동 환산을 곁들인다. 둘 다 없으면 null. */
export function wageView(l: Pick<Listing, 'attrs' | 'country'>, rates: ExchangeRate[], locale: string, text?: string): WageView | null {
  const cur = currencyOf(l.country); const rate = cur === 'VND' ? undefined : rates.find((r) => r.currency === cur)
  const amount = Number(l.attrs.wage)
  if (!Number.isFinite(amount) || amount <= 0) {
    const t = String(text ?? '').trim(); if (!t) return null
    const vnd = cur === 'KRW' ? toVnd(wonFromText(t) ?? NaN, rate) : null
    return { original: t, vnd: vnd === null ? null : formatMoney(vnd, 'VND', locale), unit: null, rateDate: vnd === null || !rate ? null : rate.updatedAt }
  }
  const u = String(l.attrs.wageUnit ?? '')
  const unit = (WAGE_UNITS as readonly string[]).includes(u) ? (u as WageUnit) : null
  const vnd = toVnd(amount, rate)
  return { original: formatMoney(amount, cur, locale), vnd: vnd === null ? null : formatMoney(vnd, 'VND', locale), unit, rateDate: vnd === null || !rate ? null : rate.updatedAt }
}
