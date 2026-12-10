import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'

/** 비밀번호 재설정 메일의 링크로 들어오는 화면. 링크로 로그인된 상태에서만 새 비밀번호를 저장할 수 있다. */
export default function ResetPage() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me, ready } = useSession()
  const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false)
  const save = () => {
    if (pw.length < 8) return setMsg(t('auth.pwShort'))
    repo.updatePassword(pw).then(() => { setDone(true); setMsg(t('auth.resetDone')) }, () => setMsg(t('auth.error')))
  }
  return (
    <section className="auth"><div className="card auth-card">
      <div className="auth-head"><h2>{t('auth.resetTitle')}</h2></div>
      {!ready ? <p className="muted">{t('common.loading')}</p> : !me ? <p className="auth-msg" data-testid="reset-bad">{t('auth.resetBad')}</p> : (
        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); save() }}>
          <label>{t('auth.newPassword')}<input data-testid="new-password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          {msg && <p className={done ? 'muted' : 'auth-msg'} role="alert" data-testid="reset-msg">{msg}</p>}
          {done ? <button type="button" className="btn btn--wide" onClick={() => nav('/')}>{t('auth.start')}</button> : <button className="btn btn--wide" data-testid="reset-save">{t('auth.resetSave')}</button>}
        </form>
      )}
    </div></section>
  )
}
