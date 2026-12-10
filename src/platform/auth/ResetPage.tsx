import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import PasswordField from './PasswordField'
import AuthShell from './AuthShell'
import { authErrorKey } from './errorText'
import { PASSWORD_MIN } from './rules'

/** 비밀번호 재설정 메일의 링크로 들어오는 화면. 링크로 로그인된 상태에서만 새 비밀번호를 저장할 수 있다. */
export default function ResetPage() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me, ready } = useSession()
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false)
  const save = () => {
    if (pw.length < PASSWORD_MIN) return setMsg(t('auth.pwShort'))
    if (pw !== pw2) return setMsg(t('auth.pwMismatch'))
    repo.updatePassword(pw).then(() => { setDone(true); setMsg(t('auth.resetDone')) }, (e) => setMsg(t(authErrorKey(e))))
  }
  return (
    <AuthShell title={t('auth.resetTitle')}>
      {!ready ? <p className="muted">{t('common.loading')}</p> : !me ? (
        <div className="auth-form"><p className="auth-msg" data-testid="reset-bad">{t('auth.resetBad')}</p><button className="btn btn--wide" onClick={() => nav('/auth')}>{t('auth.forgot')}</button></div>
      ) : (
        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); save() }}>
          <PasswordField label={t('auth.newPassword')} testId="new-password" autoComplete="new-password" value={pw} onChange={setPw} meter />
          <PasswordField label={t('auth.confirmPw')} testId="new-password2" autoComplete="new-password" value={pw2} onChange={setPw2} />
          {msg && <p className={done ? 'auth-ok' : 'auth-msg'} role="alert" data-testid="reset-msg">{msg}</p>}
          {done ? <button type="button" className="btn btn--wide" onClick={() => nav('/')}>{t('auth.start')}</button> : <button className="btn btn--wide" data-testid="reset-save">{t('auth.resetSave')}</button>}
        </form>
      )}
    </AuthShell>
  )
}
