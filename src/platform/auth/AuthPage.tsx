import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { RepoError } from '../data/errors'
import { dialFor, EMAIL_RE, joinPhone, PASSWORD_MIN } from './rules'
import { useI18n } from '../i18n'
import ProfileFields, { Consents, type ProfileForm } from './ProfileFields'
import Avatar from '../ui/Avatar'
import PasswordField from './PasswordField'
import AuthShell from './AuthShell'
import { authErrorKey } from './errorText'
import { sanitizeInternalRedirect } from './redirect'

type Tab = 'login' | 'signup' | 'forgot'

/** 로그인·가입 화면(공통). Google·Zalo 간편 로그인이 먼저(베트남어면 Zalo 먼저), 이메일 로그인과 가입은 탭으로 분리.
 *  DB 연결 전(시험 모드)에는 예전 그대로 닉네임 가입·회원 선택만 보여 준다(자동 시험이 이 경로를 씀). */
export default function AuthPage() {
  const { t, language, country } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const [tab, setTab] = useState<Tab>('login'); const [msg, setMsg] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('')
  const [needConfirm, setNeedConfirm] = useState(false); const [cool, setCool] = useState(0)
  const back = sanitizeInternalRedirect(useSearchParams()[0].get('redirect')) ?? '/'
  const [f, setF] = useState<ProfileForm>({ nickname: '', country: country || 'KR', language, nationality: '', dial: dialFor(country || 'KR'), phone: '', avatar: null, terms: false, age14: false, marketing: false })
  const set = (p: Partial<ProfileForm>) => setF((x) => ({ ...x, ...p, ...(p.country ? { dial: dialFor(p.country) } : {}) }))
  const local = useAsync(async (r) => (r.localMembers ? r.localMembers() : []), [])
  useEffect(() => { if (cool <= 0) return; const i = setTimeout(() => setCool(cool - 1), 1000); return () => clearTimeout(i) }, [cool])
  const run = async (fn: () => Promise<void>, fallback: Parameters<typeof authErrorKey>[1] = 'auth.error') => {
    setBusy(true); setMsg(''); setOk('')
    try { await fn() } catch (e) { setNeedConfirm(e instanceof RepoError && e.code === 'email_not_confirmed'); setMsg(t(authErrorKey(e, fallback))) } finally { setBusy(false) }
  }

  if (repo.mode !== 'supabase') {
    return (
      <section>
        <h2>{t('auth.title')}</h2>
        {me && <p className="muted">✓ {me.nickname} <button onClick={() => void repo.signOut()}>{t('auth.signout')}</button></p>}
        <form className="card" onSubmit={(e) => { e.preventDefault(); if (f.nickname.trim()) void repo.signUpEmail('', '', f.nickname).then(() => nav(back)) }}>
          <label>{t('auth.nickname')}<input data-testid="nick" value={f.nickname} onChange={(e) => set({ nickname: e.target.value })} /></label>
          <button data-testid="signup">{t('auth.signup')}</button>
        </form>
        <h3>{t('auth.members')}</h3>
        <ul className="list">{(local.data ?? []).map((m) => <li key={m.id}><span>{m.nickname}{me?.id === m.id ? ' ✓' : ''}</span><button onClick={() => void repo.localSwitch?.(m.id).then(() => nav(back))}>{t('auth.pick')}</button></li>)}</ul>
      </section>
    )
  }

  if (me) {
    return (
      <AuthShell logo={false}>
        <div className="auth-center">
          <Avatar member={me} size={72} />
          <h2>{me.nickname}</h2><p className="muted">✓ {t('auth.signedIn')}</p>
          <button className="btn btn--wide" onClick={() => nav(back)}>{t('auth.start')}</button>
          <button className="btn btn--ghost btn--wide" onClick={() => nav('/account')}>{t('acct.link')}</button>
          <button className="btn btn--ghost btn--wide" data-testid="signout" onClick={() => void repo.signOut()}>{t('auth.signout')}</button>
        </div>
      </AuthShell>
    )
  }

  const login = () => {
    if (!EMAIL_RE.test(email)) return setMsg(t('auth.emailBad'))
    if (!pw) return setMsg(t('auth.fillAll'))
    void run(async () => { await repo.signInEmail(email, pw); nav(back) }, 'auth.err.invalid')
  }
  const signup = () => {
    if (!f.nickname.trim()) return setMsg(t('auth.nickRequired'))
    if (!EMAIL_RE.test(email)) return setMsg(t('auth.emailBad'))
    if (pw.length < PASSWORD_MIN) return setMsg(t('auth.pwShort'))
    if (pw !== pw2) return setMsg(t('auth.pwMismatch'))
    const phone = joinPhone(f.dial, f.phone); if (phone === null) return setMsg(t('auth.phoneBad'))
    if (!f.terms || !f.age14) return setMsg(t('auth.termsNeeded'))
    void run(async () => {
      const r = await repo.signUpEmail(email, pw, f.nickname.trim(), { country: f.country, language: f.language, nationality: f.nationality || undefined, phone: phone || undefined, avatar: f.avatar, marketing: f.marketing })
      if (r === 'signed-in') nav(back); else { setOk(t('auth.confirmEmail')); setNeedConfirm(true) }
    })
  }
  const forgot = () => {
    if (!EMAIL_RE.test(email)) return setMsg(t('auth.emailBad'))
    // 가입 여부와 무관하게 같은 안내를 보여 준다(이메일 존재 열거 방지, JOBI 규칙). 요청 과다만 알린다.
    void run(async () => { try { await repo.requestPasswordReset(email) } catch (e) { if (e instanceof RepoError && e.code === 'rate_limited') throw e } setOk(t('auth.resetSentGeneric')) })
  }
  const resend = () => void run(async () => { await repo.resendConfirmation(email); setCool(60); setOk(t('auth.resendDone')) })
  const go = (x: Tab) => { setTab(x); setMsg(''); setOk(''); setNeedConfirm(false) }
  const socials = [
    <button key="g" className="btn btn--google btn--wide" data-testid="google-login" disabled={busy} onClick={() => void run(() => repo.signInGoogle())}><span className="g-mark" aria-hidden>G</span>{t('auth.google')}</button>,
    repo.zalo && <button key="z" className="btn btn--zalo btn--wide" data-testid="zalo-login" disabled={busy} onClick={() => void run(() => repo.zalo!.start(back))}>{t('auth.zalo')}</button>,
  ].filter(Boolean)
  if (language === 'vi') socials.reverse() // 기본은 Google이 앞, 베트남어만 Zalo가 앞(확정 설계)

  return (
    <AuthShell title={t('auth.welcome')} sub={t('auth.welcomeSub')}>
      <div className="auth-socials">{socials}</div>
      <div className="auth-or"><span>{t('auth.or')}</span></div>
      {tab !== 'forgot' && (
        <div className="auth-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'login'} className={tab === 'login' ? 'on' : ''} data-testid="tab-login" onClick={() => go('login')}>{t('auth.tabLogin')}</button>
          <button role="tab" aria-selected={tab === 'signup'} className={tab === 'signup' ? 'on' : ''} data-testid="tab-signup" onClick={() => go('signup')}>{t('auth.tabSignup')}</button>
        </div>
      )}
      <form className="auth-form" noValidate onSubmit={(e) => { e.preventDefault(); if (tab === 'login') login(); else if (tab === 'signup') signup(); else forgot() }}>
        {tab === 'forgot' && <h3>{t('auth.resetTitle')}</h3>}
        {tab === 'signup' && <ProfileFields v={f} set={set} showTerms={false} />}
        <label>{t('auth.email')}<input data-testid="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {tab !== 'forgot' && <PasswordField label={tab === 'signup' ? t('auth.pwHint') : t('auth.password')} testId="password" autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} value={pw} onChange={setPw} meter={tab === 'signup'} />}
        {tab === 'signup' && <PasswordField label={t('auth.confirmPw')} testId="password2" autoComplete="new-password" value={pw2} onChange={setPw2} />}
        {tab === 'signup' && <Consents v={f} set={set} />}
        {msg && <p className="auth-msg" role="alert" data-testid="auth-msg">{msg}</p>}
        {ok && <p className="auth-ok" role="status" data-testid="auth-ok">{ok}</p>}
        {needConfirm && EMAIL_RE.test(email) && <button type="button" className="btn btn--ghost btn--wide" data-testid="resend" disabled={busy || cool > 0} onClick={resend}>{t('auth.resend')}{cool > 0 ? ` (${cool})` : ''}</button>}
        <button className="btn btn--wide" data-testid={tab === 'signup' ? 'signup-submit' : tab === 'login' ? 'login' : 'reset-send'} disabled={busy}>{tab === 'login' ? t('auth.login') : tab === 'signup' ? t('auth.signup') : t('auth.resetSend')}</button>
        {tab === 'login' && <button type="button" className="link auth-forgot" data-testid="forgot" onClick={() => go('forgot')}>{t('auth.forgot')}</button>}
        {tab === 'forgot' && <button type="button" className="link auth-forgot" onClick={() => go('login')}>{t('auth.back')}</button>}
      </form>
    </AuthShell>
  )
}
