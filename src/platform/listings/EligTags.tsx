import { useI18n } from '../i18n'
import type { Listing } from '../data/types'
import { eligibilityTags } from './eligibility'
import './jobMessages'

/** 원문에 적힌 채용 대상 조건 표시(베트남인 채용·외국인 가능·고용허가제·비자·한국 국적 필요). 없으면 아무것도 그리지 않는다. */
export function EligTags({ l, visa = true, testid }: { l: Pick<Listing, 'attrs'>; visa?: boolean; testid: string }) {
  const { t } = useI18n(); const tags = eligibilityTags(l).filter((x) => visa || x.key !== 'elig.visa')
  if (!tags.length) return null
  return <span className="elig" data-testid={testid}>{tags.map((x) => <span key={x.key} className={`elig-tag elig-tag--${x.key.slice(5)}`}>{t(x.key, x.d ? { d: x.d } : undefined)}</span>)}</span>
}
