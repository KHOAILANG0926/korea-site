import { useState } from 'react'
import { useI18n } from '../i18n'
import { Icon } from '../ui/icons'
import { passwordStrength } from './rules'

/** 비밀번호 입력 칸(보기/숨기기 토글). JOBI PasswordField 재사용 — 가입·재설정·로그인이 같은 부품을 쓴다. */
export default function PasswordField({ label, value, onChange, testId, autoComplete, meter }: { meter?: boolean; label: string; value: string; onChange: (v: string) => void; testId?: string; autoComplete?: string }) {
  const { t } = useI18n(); const [show, setShow] = useState(false)
  return (
    <label>{label}
      <span className="pw-wrap">
        <input data-testid={testId} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="pw-toggle" tabIndex={-1} aria-label={show ? t('auth.hide') : t('auth.show')} data-testid={testId ? `${testId}-toggle` : undefined} onClick={() => setShow((v) => !v)}>{show ? Icon.eyeOff({ size: 18 }) : Icon.eye({ size: 18 })}</button>
      </span>
      {meter && value && <span className="pw-meter" data-testid="pw-strength" data-level={passwordStrength(value)}><i /><i /><i /><small>{t('auth.strength')}: {t(`auth.s${passwordStrength(value)}` as 'auth.s0')}</small></span>}
    </label>
  )
}
