import { useI18n } from '../../platform/i18n'
// 실제 자금 이동 코드는 없다(법적 요건 확인 전). 화면은 준비 중 안내만.
export default function Finance() {
  const { t } = useI18n()
  return (
    <section>
      <h2>{t('finance.title')}</h2><p className="muted" data-testid="finance-note">{t('finance.note')}</p>
      <ul className="cards">{(['finance.p1', 'finance.p2', 'finance.p3', 'finance.p4'] as const).map((k) => <li key={k} className="card disabled">{t(k)}</li>)}</ul>
    </section>
  )
}
