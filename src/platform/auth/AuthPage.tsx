import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { RepoError } from '../data/errors'
import { useI18n } from '../i18n'
import type { Lang } from '../i18n'
import ProfileFields, { type ProfileForm } from './ProfileFields'
import Avatar from '../ui/Avatar'
import PasswordField from './PasswordField'
import { sanitizeInternalRedirect } from './redirect'

type Tab = 'login' | 'signup' | 'forgot'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 로그인·가입 화면(공통). Google 간편 가입/로그인이 먼저, 이메일 로그인과 가입은 탭으로 분리.
 *  DB 연결 전(시험 모드)에는 예전 그대로 닉네임 가입·회원 선택만 보여 준다(자동 시험이 이 경로를 씀). */
export default function AuthPage() {
  const { t, language, country } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const [tab, setTab] = useState<Tab>('login'); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('')
  const back = sanitizeInternalRedirect(useSearchParams()[0].get('redirect')) ?? '/'
  const [f, setF] = useState<ProfileForm>({ nickname: '', country: country || 'KR', language, nationality: '', phone: '', avatar: null, terms: false })
  const set = (p: Partial<ProfileForm>) => setF((x) => ({ ...x, ...p }))
  const local = useAsync(async (r) => (r.localMembers ? r.localMembers() : []), [])
  const run = async (fn: () => Promise<void>, bad = t('auth.error')) => { setBusy(true); setMsg(''); try { await fn() } catch (e) { setMsg(e instanceof RepoError && e.code === 'invalid_file' ? t('auth.photoBad') : bad) } finally { setBusy(false) } }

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
      <section className="auth">
        <div className="card auth-card auth-center">
          <Avatar member={me} size={72} />
          <h2>{me.nickname}</h2><p className="muted">✓ {t('auth.signedIn')}</p>
          <button className="btn btn--wide" onClick={() => nav(back)}>{t('auth.start')}</button>
          <button className="btn btn--ghost btn--wide" data-testid="signout" onClick={() => void repo.signOut()}>{t('auth.signout')}</button>
        </div>
      </section>
    )
  }

  const login = () => {
    if (!EMAIL.test(email)) return setMsg(t('auth.emailBad'))
    void run(async () => { await repo.signInEmail(email, pw); nav(back) }, t('auth.wrong'))
  }
  const signup = () => {
    if (!f.nickname.trim()) return setMsg(t('auth.nickRequired'))
    if (!EMAIL.test(email)) return setMsg(t('auth.emailBad'))
    if (pw.length < 6) return setMsg(t('auth.pwShort'))
    if (pw !== pw2) return setMsg(t('auth.pwMismatch'))
    if (!f.terms) return setMsg(t('auth.termsNeeded'))
    void run(async () => {
      const r = await repo.signUpEmail(email, pw, f.nickname.trim(), { country: f.country, language: f.language, nationality: f.nationality || undefined, phone: f.phone.trim() || undefined, avatar: f.avatar })
      if (r === 'signed-in') nav(back); else setMsg(t('auth.confirmEmail'))
    })
  }
  // 가입 여부와 무관하게 같은 안내를 보여 준다(이메일 존재 열거 방지, JOBI 규칙).
  const forgot = () => {
    if (!EMAIL.test(email)) return setMsg(t('auth.emailBad'))
    void run(async () => { await repo.requestPasswordReset(email).catch(() => undefined); setMsg(t('auth.resetSentGeneric')) })
  }
  const go = (x: Tab) => { setTab(x); setMsg('') }

  return (
    <section className="auth">
      <div className="card auth-card">
        <div className="auth-head"><div className="auth-logo" aria-hidden>🌏</div><h2>{t('auth.welcome')}</h2><p className="muted">{t('auth.welcomeSub')}</p></div>
        <button className="btn btn--google btn--wide" data-testid="google-login" disabled={busy} onClick={() => void run(() => repo.signInGoogle())}><span className="g-mark" aria-hidden>G</span>{t('auth.google')}</button>
        {repo.zalo && <button className="btn btn--zalo btn--wide" data-testid="zalo-login" disabled={busy} onClick={() => void run(() => repo.zalo!.start(back))}>{t('auth.zalo')}</button>}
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
          {tab !== 'forgot' && <PasswordField label={tab === 'signup' ? t('auth.pwHint') : t('auth.password')} testId="password" autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} value={pw} onChange={setPw} />}
          {tab === 'signup' && <PasswordField label={t('auth.confirmPw')} testId="password2" autoComplete="new-password" value={pw2} onChange={setPw2} />}
          {tab === 'signup' && <label className="pf-terms"><input data-testid="terms" type="checkbox" checked={f.terms} onChange={(e) => set({ terms: e.target.checked })} /><span>{t('auth.terms')}</span></label>}
          {msg && <p className="auth-msg" role="alert" data-testid="auth-msg">{msg}</p>}
          <button className="btn btn--wide" data-testid={tab === 'signup' ? 'signup-submit' : tab === 'login' ? 'login' : 'reset-send'} disabled={busy}>{tab === 'login' ? t('auth.login') : tab === 'signup' ? t('auth.signup') : t('auth.resetSend')}</button>
          {tab === 'login' && <button type="button" className="link auth-forgot" data-testid="forgot" onClick={() => go('forgot')}>{t('auth.forgot')}</button>}
          {tab === 'forgot' && <button type="button" className="link auth-forgot" onClick={() => go('login')}>{t('auth.back')}</button>}
        </form>
      </div>
    </section>
  )
}
export type { Lang }
