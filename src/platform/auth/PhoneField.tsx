import { useI18n } from '../i18n'
import { DIAL } from './rules'

/** 휴대전화: 국가번호(나라별) + 번호. 값은 { dial, local } — 합치기·검사는 rules.joinPhone. */
export default function PhoneField({ dial, local, onChange, testId = 'phone' }: { dial: string; local: string; onChange: (v: { dial: string; local: string }) => void; testId?: string }) {
  const { t } = useI18n()
  return (
    <label>{t('auth.phone')}
      <span className="phone-row">
        <select aria-label={t('auth.dial')} data-testid={`${testId}-dial`} value={dial} onChange={(e) => onChange({ dial: e.target.value, local })}>{[...new Set(Object.values(DIAL))].map((d) => <option key={d} value={d}>{d}</option>)}</select>
        <input data-testid={testId} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} value={local} onChange={(e) => onChange({ dial, local: e.target.value })} />
      </span>
      <small className="muted">{t('auth.phoneNote')}</small>
    </label>
  )
}
