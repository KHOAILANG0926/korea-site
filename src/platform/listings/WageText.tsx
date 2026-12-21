import './wageMessages'
import { useAsync } from '../data/provider'
import { useI18n, type TextKey } from '../i18n'
import { krText } from './krTerms'
import type { Listing } from '../data/types'
import { wageView, type ExchangeRate } from './wage'

/** 환율 목록(한 화면에서 한 번 읽는다). 못 읽으면 빈 목록 — 환산 없이 원래 급여만 보인다. */
export function useRates(): ExchangeRate[] { return useAsync((r) => r.exchangeRates().catch(() => [])).data ?? [] }

/** '시급 10,320원 ~ 10,320원'처럼 범위의 두 끝이 같으면 한 번만(값은 그대로) */
export const samePay = (s: string) => s.replace(/(\d[\d,.]*\s*(?:만\s*)?원)\s*~\s*\1(?!\d)/g, '$1')

/** 원래 급여 + 베트남 동 환산(환율이 있을 때만). 급여 칸이 없으면 급여 글(text, 급여 칸이 있는 종류만 넘김)을 원문 그대로 + 금액 하나면 동 환산, 그것도 없으면 fallback(가격 글). */
export function WageText({ l, rates, fallback, detail, text }: { l: Pick<Listing, 'attrs' | 'country'>; rates: ExchangeRate[]; fallback?: string; detail?: boolean; text?: string }) {
  const { t, language } = useI18n(); const v = wageView(l, rates, language, text && samePay(text))
  if (!v) return <>{krText(samePay(fallback ?? ''), language)}</>
  return <span data-testid="wage">
    {v.unit && <>{t(`wage.unit.${v.unit}` as TextKey)} </>}<b data-testid="wage-original">{krText(v.original, language)}</b>
    {v.vnd && <small data-testid="wage-vnd"> {t('wage.approx' as TextKey, { v: v.vnd })}{detail && v.rateDate ? ` · ${t('wage.rateAt' as TextKey, { d: new Date(v.rateDate).toLocaleDateString(language) })}` : ''}
      {detail && <>{' · '}<RateSource /></>}</small>}
  </span>
}

/** 환율 출처 표시(ExchangeRate-API 공개 주소의 이용 조건). 상세는 급여 옆, 목록은 카드마다가 아니라 목록 아래 한 번. */
export function RateSource() {
  const { t } = useI18n()
  return <a data-testid="wage-rate-src" href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" title={t('wage.rateSrc' as TextKey)}>Rates By Exchange Rate API</a>
}
