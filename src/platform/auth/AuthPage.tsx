import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'

/** 로그인 화면(공통). Google 간편 로그인이 먼저, 이메일은 보조. DB 연결 전(시험 모드)에는 닉네임 가입·회원 선택. */
export default function AuthPage() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [nick, setNick] = useState(''); const [msg, setMsg] = useState('')
  const local = useAsync(async (r) => (r.localMembers ? r.localMembers() : []), [])
  const fail = () => setMsg(t('auth.error'))
  return (
    <section>
      <h2>{t('auth.title')}</h2>
      {me && <p className="muted">✓ {me.nickname} <button onClick={() => void repo.signOut()}>{t('auth.signout')}</button></p>}
      {repo.mode === 'supabase' ? (
        <div className="card">
          <button data-testid="google-login" onClick={() => void repo.signInGoogle().catch(fail)}>G · {t('auth.google')}</button>
          <p className="muted">{t('auth.or')}</p>
          <form onSubmit={(e) => { e.preventDefault(); void repo.signInEmail(email, pw).then(() => nav('/'), fail) }}>
            <label>{t('auth.email')}<input data-testid="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>{t('auth.password')}<input data-testid="password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <label>{t('auth.nickname')}<input data-testid="nick" value={nick} onChange={(e) => setNick(e.target.value)} /></label>
            <div className="row">
              <button data-testid="login">{t('auth.login')}</button>
              <button type="button" data-testid="signup" onClick={() => void repo.signUpEmail(email, pw, nick || email.split('@')[0]).then((r) => (r === 'signed-in' ? nav('/') : setMsg(t('auth.confirmEmail'))), fail)}>{t('auth.signup')}</button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <form className="card" onSubmit={(e) => { e.preventDefault(); if (nick.trim()) void repo.signUpEmail('', '', nick).then(() => nav('/')) }}>
            <label>{t('auth.nickname')}<input data-testid="nick" value={nick} onChange={(e) => setNick(e.target.value)} /></label>
            <button data-testid="signup">{t('auth.signup')}</button>
          </form>
          <h3>{t('auth.members')}</h3>
          <ul className="list">{(local.data ?? []).map((m) => <li key={m.id}><span>{m.nickname}{me?.id === m.id ? ' ✓' : ''}</span><button onClick={() => void repo.localSwitch?.(m.id).then(() => nav('/'))}>{t('auth.pick')}</button></li>)}</ul>
        </>
      )}
      {msg && <p className="muted" data-testid="auth-msg">{msg}</p>}
    </section>
  )
}
