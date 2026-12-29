import { useI18n } from '../../platform/i18n'
import { PcIcon, PcIconDefs } from '../../platform/ui/PcIcons'
import { pcText } from '../../platform/ui/pcText'
import { useIsPc } from '../../platform/ui/useIsPc'

const KINDS = ['finance.p1', 'finance.p2', 'finance.p3', 'finance.p4'] as const
// 실제 자금 이동 코드는 없다(법적 요건 확인 전). 화면은 준비 중 안내만. 휴대폰은 다른 준비 중 서비스와 같은 틀(.mo-svc)
export default function Finance() {
  const { t, language } = useI18n(); const x = pcText(language); const pc = useIsPc()
  if (!pc) return (
    <div className="mo mo-svc"><PcIconDefs />
      <section className="mo-ban"><h2>{t('finance.title')}<b>{x('soon')}</b></h2><p data-testid="finance-note">{t('finance.note')}</p><PcIcon id="remit" /></section>
      <ul className="mo-rows">{KINDS.map((k) => <li key={k}>{t(k)}<span>{x('soon')}</span></li>)}</ul>
    </div>
  )
  return (
    <section>
      <h2>{t('finance.title')}</h2><p className="muted" data-testid="finance-note">{t('finance.note')}</p>
      <ul className="cards">{KINDS.map((k) => <li key={k} className="card disabled">{t(k)}</li>)}</ul>
    </section>
  )
}
