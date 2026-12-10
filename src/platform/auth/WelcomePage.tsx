import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import ProfileFields, { type ProfileForm } from './ProfileFields'

/** 첫 로그인(특히 Google 가입)에서 필수 정보·약관 동의를 한 번 받는 화면. 끝나면 모든 서비스가 같은 회원 정보를 쓴다. */
export default function WelcomePage() {
  const { t, setLanguage } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me, ready } = useSession()
  const [f, setF] = useState<ProfileForm | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (!me) return <Navigate to="/auth" replace />
  const v: ProfileForm = f ?? { nickname: me.nickname, country: me.country, language: me.language as ProfileForm['language'], nationality: me.nationality ?? '', phone: me.phone ?? '', avatar: null, terms: false }
  const set = (p: Partial<ProfileForm>) => setF({ ...v, ...p })
  const submit = async () => {
    if (!v.nickname.trim()) return setMsg(t('auth.nickRequired'))
    if (!v.terms) return setMsg(t('auth.termsNeeded'))
    setBusy(true); setMsg('')
    try {
      await repo.updateProfile({ nickname: v.nickname.trim(), country: v.country, language: v.language, nationality: v.nationality || undefined, phone: v.phone.trim(), acceptTerms: true })
      if (v.avatar) await repo.setAvatar(v.avatar)
      setLanguage(v.language); nav('/', { replace: true })
    } catch { setMsg(t('auth.error')) } finally { setBusy(false) }
  }
  return (
    <section className="auth"><div className="card auth-card">
      <div className="auth-head"><h2>{t('auth.completeTitle')}</h2><p className="muted">{t('auth.completeSub')}</p></div>
      <form className="auth-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <ProfileFields v={v} set={set} avatarUrl={me.avatarUrl} />
        {msg && <p className="auth-msg" role="alert" data-testid="auth-msg">{msg}</p>}
        <button className="btn btn--wide" data-testid="welcome-submit" disabled={busy}>{t('auth.start')}</button>
      </form>
    </div></section>
  )
}
