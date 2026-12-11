import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { RepoError } from '../data/errors'
import { dialFor, EMAIL_RE, joinPhone, PASSWORD_MIN } from './rules'
import { useI18n } from '../i18n'
import { Consents, type ProfileForm } from './ProfileFields'
import PhoneField from './PhoneField'
import { COUNTRIES, LANGS, languageName, regionName } from '../i18n'
import type { Lang } from '../i18n'
import Avatar from '../ui/Avatar'
import PasswordField from './PasswordField'
import AuthShell from './AuthShell'
import { authErrorKey } from './errorText'
import { sanitizeInternalRedirect } from './redirect'

type Tab = 'login' | 'join' | 'signup' | 'forgot' | 'findid'

/** 로그인·가입 화면(공통, 알바몬 모바일과 같은 구성 — 대표 2026-12-11). 위: 개인회원/기업회원 → 이메일 로그인 → 아래: Zalo·Google → 아이디 찾기·비밀번호 찾기·회원가입. 가입은 별도 화면(약관 → 정보 입력).
 *  DB 연결 전(시험 모드)에는 예전 그대로 닉네임 가입·회원 선택만 보여 준다(자동 시험이 이 경로를 씀). */
export default function AuthPage() {
  const { t, language, country } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const [tab, setTab] = useState<Tab>('login'); const [msg, setMsg] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('')
  const [needConfirm, setNeedConfirm] = useState(false); const [cool, setCool] = useState(0)
  const [kind, setKind] = useState<'personal' | 'business'>('personal'); const [biz, setBiz] = useState('')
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
      <AuthShell>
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
    if (kind === 'business' && !biz.trim()) return setMsg(t('auth.bizNameReq'))
    void run(async () => {
      const r = await repo.signUpEmail(email, pw, f.nickname.trim(), { country: f.country, language: f.language, nationality: f.nationality || undefined, phone: phone || undefined, avatar: f.avatar, marketing: f.marketing, business: kind === 'business' ? biz.trim() : undefined })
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
  const nick = f.nickname.trim()
  const valid = f.terms && f.age14 && EMAIL_RE.test(email) && pw.length >= PASSWORD_MIN && pw === pw2 && !!nick && (kind === 'personal' || !!biz.trim())
  const socials = (
    <div className="ab-social">
      {repo.zalo && <button type="button" className="ab-circle ab-circle--zalo" data-testid="zalo-login" aria-label={t('auth.zalo')} title={t('auth.zalo')} disabled={busy} onClick={() => void run(() => repo.zalo!.start(back))}>Z</button>}
      <button type="button" className="ab-circle ab-circle--google" data-testid="google-login" aria-label={t('auth.google')} title={t('auth.google')} disabled={busy} onClick={() => void run(() => repo.signInGoogle())}>G</button>
    </div>
  )
  const KindTabs = (
    <div className="ab-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={kind === 'personal'} className={kind === 'personal' ? 'on' : ''} data-testid="kind-personal" onClick={() => setKind('personal')}>{t('auth.tabPersonal')}</button>
      <button type="button" role="tab" aria-selected={kind === 'business'} className={kind === 'business' ? 'on' : ''} data-testid="kind-business" onClick={() => setKind('business')}>{t('auth.tabBusiness')}</button>
    </div>
  )
  const Msgs = (<>
    {msg && <p className="auth-msg" role="alert" data-testid="auth-msg">{msg}</p>}
    {ok && <p className="auth-ok" role="status" data-testid="auth-ok">{ok}</p>}
    {needConfirm && EMAIL_RE.test(email) && <button type="button" className="ab-sub" data-testid="resend" disabled={busy || cool > 0} onClick={resend}>{t('auth.resend')}{cool > 0 ? ` (${cool})` : ''}</button>}
  </>)
  const title = tab === 'login' ? t('auth.goLogin') : tab === 'join' ? t('auth.signupTitle') : tab === 'signup' ? (kind === 'business' ? t('auth.joinBusiness') : t('auth.joinPersonal')) : tab === 'findid' ? t('auth.findIdTitle') : t('auth.resetTitle')
  const goBack = () => { if (tab === 'login') nav(-1); else if (tab === 'signup') go('join'); else go('login') }
  const userIc = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>
  const lockIc = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>

  return (
    <AuthShell wide={tab === 'signup'}>
      <div className="ab">
        <div className="ab-bar"><button type="button" className="ab-back" aria-label={t('auth.back')} onClick={goBack}>←</button><h1>{title}</h1></div>

        {tab === 'login' && (<>
          {KindTabs}
          <form className="ab-form" noValidate onSubmit={(e) => { e.preventDefault(); login() }}>
            <label className="ab-input">{userIc}<input data-testid="email" type="email" autoComplete="email" placeholder={t('auth.email')} aria-label={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="ab-input">{lockIc}<input data-testid="password" type="password" autoComplete="current-password" placeholder={t('auth.password')} aria-label={t('auth.password')} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            {Msgs}
            <button className="ab-btn" data-testid="login" disabled={busy}>{t('auth.login')}</button>
          </form>
          {socials}
          <div className="ab-links">
            <button type="button" data-testid="find-id" onClick={() => go('findid')}>{t('auth.findId')}</button>
            <button type="button" data-testid="forgot" onClick={() => go('forgot')}>{t('auth.findPw')}</button>
            <button type="button" className="strong" data-testid="tab-signup" onClick={() => go('join')}>{t('auth.goSignup')}</button>
          </div>
        </>)}

        {tab === 'join' && (
          <div className="ab-join-choose">
            <div className="ab-card"><h2>{t('auth.joinPersonalCard')}</h2><p className="muted">{t('auth.joinPersonalSub')}</p><button type="button" className="ab-btn" data-testid="join-personal" onClick={() => { setKind('personal'); go('signup') }}>{t('auth.joinPersonal')}</button>{socials}</div>
            <div className="ab-card"><h2>{t('auth.joinBusinessCard')}</h2><p className="muted">{t('auth.joinBusinessSub')}</p><button type="button" className="ab-btn ab-btn--dark" data-testid="join-business" onClick={() => { setKind('business'); go('signup') }}>{t('auth.joinBusiness')}</button></div>
            <div className="ab-strip">{t('auth.haveAccount')}<button type="button" className="ab-pill" data-testid="tab-login" onClick={() => go('login')}>{t('auth.goLogin')} ›</button></div>
            {Msgs}
          </div>
        )}

        {tab === 'signup' && (
          <form className="ab-form ab-join" noValidate onSubmit={(e) => { e.preventDefault(); signup() }}>
            <h3 className="ab-sec">{t('auth.consentTitle')} <i className="req">*</i></h3>
            <div className="ab-consent"><Consents v={f} set={set} withAll /></div>
            <label><span>{t('auth.email')} <i className=\"req\">*</i></span><input data-testid="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <PasswordField label={`${t('auth.pwHint')} *`} testId="password" autoComplete="new-password" value={pw} onChange={setPw} meter />
            <PasswordField label={`${t('auth.confirmPw')} *`} testId="password2" autoComplete="new-password" value={pw2} onChange={setPw2} />
            <label><span>{t('auth.nickname')} <i className=\"req\">*</i></span><input data-testid="nick" value={f.nickname} maxLength={40} autoComplete="nickname" onChange={(e) => set({ nickname: e.target.value })} /></label>
            {kind === 'business' && <label><span>{t('me.bizName')} <i className=\"req\">*</i></span><input data-testid="biz-name" value={biz} maxLength={80} onChange={(e) => setBiz(e.target.value)} /></label>}
            <label><span>{t('auth.country')} <i className=\"req\">*</i></span><select data-testid="country" value={f.country} onChange={(e) => set({ country: e.target.value })}>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
            <label><span>{t('auth.language')} <i className=\"req\">*</i></span><select data-testid="language" value={f.language} onChange={(e) => set({ language: e.target.value as Lang })}>{LANGS.map((l) => <option key={l} value={l}>{languageName(language, l)}</option>)}</select></label>
            <PhoneField dial={f.dial} local={f.phone} onChange={(x) => set({ dial: x.dial, phone: x.local })} />
            {Msgs}
            <button className="ab-btn ab-btn--center" data-testid="signup-submit" disabled={busy || !valid}>{t('auth.signupDo')}</button>
          </form>
        )}

        {tab === 'forgot' && (
          <form className="ab-form" noValidate onSubmit={(e) => { e.preventDefault(); forgot() }}>
            <label className="ab-input">{userIc}<input data-testid="email" type="email" autoComplete="email" placeholder={t('auth.email')} aria-label={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {Msgs}
            <button className="ab-btn" data-testid="reset-send" disabled={busy}>{t('auth.resetSend')}</button>
          </form>
        )}

        {tab === 'findid' && <div className="ab-form"><p>{t('auth.findIdBody')}</p><button type="button" className="ab-btn" onClick={() => go('login')}>{t('auth.goLogin')}</button></div>}
      </div>
    </AuthShell>
  )
}
