import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import ProfileFields, { type ProfileForm } from './ProfileFields'
import AuthShell from './AuthShell'
import { authErrorKey } from './errorText'
import { dialFor, joinPhone, splitPhone } from './rules'

/** 첫 로그인(특히 Google·Zalo 가입)에서 필수 정보·약관 동의를 한 번 받는 화면. 끝나면 모든 서비스가 같은 회원 정보를 쓴다. */
export default function WelcomePage() {
  const { t, setLanguage } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me, ready } = useSession()
  const [f, setF] = useState<ProfileForm | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (!me) return <Navigate to="/auth" replace />
  const ph = splitPhone(me.phone, dialFor(me.country))
  const v: ProfileForm = f ?? { nickname: me.nickname, country: me.country, language: me.language as ProfileForm['language'], nationality: me.nationality ?? '', dial: ph.dial, phone: ph.local, avatar: null, terms: false, age14: false, marketing: !!me.marketingOptIn }
  const set = (p: Partial<ProfileForm>) => setF({ ...v, ...p, ...(p.country ? { dial: dialFor(p.country) } : {}) })
  const submit = async () => {
    if (!v.nickname.trim()) return setMsg(t('auth.nickRequired'))
    const phone = joinPhone(v.dial, v.phone); if (phone === null) return setMsg(t('auth.phoneBad'))
    if (!v.terms || !v.age14) return setMsg(t('auth.termsNeeded'))
    setBusy(true); setMsg('')
    try {
      await repo.updateProfile({ nickname: v.nickname.trim(), country: v.country, language: v.language, nationality: v.nationality || undefined, phone, marketingOptIn: v.marketing, acceptTerms: true })
      if (v.avatar) await repo.setAvatar(v.avatar)
      setLanguage(v.language); nav('/', { replace: true })
    } catch (e) { setMsg(t(authErrorKey(e))) } finally { setBusy(false) }
  }
  return (
    <AuthShell title={t('auth.completeTitle')} sub={t('auth.completeSub')}>
      <form className="auth-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <ProfileFields v={v} set={set} avatarUrl={me.avatarUrl} />
        {msg && <p className="auth-msg" role="alert" data-testid="auth-msg">{msg}</p>}
        <button className="btn btn--wide" data-testid="welcome-submit" disabled={busy}>{t('auth.start')}</button>
      </form>
    </AuthShell>
  )
}
