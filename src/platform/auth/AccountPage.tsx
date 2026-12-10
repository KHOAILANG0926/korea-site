import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'
import Avatar from '../ui/Avatar'
import AuthShell from './AuthShell'
import PasswordField from './PasswordField'
import { authErrorKey } from './errorText'
import { EMAIL_RE, PASSWORD_MIN } from './rules'

const PROVIDER: Record<string, string> = { email: 'Email', google: 'Google', zalo: 'Zalo' }

/** 계정 관리(로그인 정보·비밀번호·이메일·기기·수신 동의·계정 삭제). 프로필 편집(닉네임·사진·나라 등)은 내 정보 화면. */
export default function AccountPage() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const info = useAsync((r) => r.authInfo(), [me?.id])
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [newEmail, setNewEmail] = useState(''); const [del, setDel] = useState('')
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({})
  const say = (k: string, ok: boolean, text: string) => setMsg((m) => ({ ...m, [k]: { ok, text } }))
  const Msg = ({ k }: { k: string }) => (msg[k] ? <p className={msg[k].ok ? 'auth-ok' : 'auth-msg'} role="alert" data-testid={`msg-${k}`}>{msg[k].text}</p> : null)
  const zaloOnly = !!info.data && info.data.email === null
  return (
    <Gate>
      {me && (
        <AuthShell title={t('acct.title')} logo={false} wide>
          <div className="auth-section"><div className="pf-photo"><Avatar member={me} size={56} /><div><b>{me.nickname}</b><div><Link to="/me">{t('me.title')} →</Link></div></div></div></div>

          <div className="auth-section"><h3>{t('acct.login')}</h3>
            <p className="muted">{t('acct.email')}: <b data-testid="acct-email">{info.data?.email ?? '—'}</b>{info.data?.email && <> · {info.data.emailConfirmed ? t('acct.confirmed') : t('acct.unconfirmed')}</>}</p>
            <div className="chips" aria-label={t('acct.methods')}>{(info.data?.providers ?? []).map((p) => <span key={p} className="chip">{PROVIDER[p] ?? p}</span>)}</div>
            {zaloOnly && <p className="muted">{t('acct.zaloNote')}</p>}
          </div>

          {!zaloOnly && <>
            <form className="auth-section auth-form" noValidate onSubmit={(e) => { e.preventDefault()
              if (pw.length < PASSWORD_MIN) return say('pw', false, t('auth.pwShort')); if (pw !== pw2) return say('pw', false, t('auth.pwMismatch'))
              repo.updatePassword(pw).then(() => { setPw(''); setPw2(''); say('pw', true, t('acct.pwSaved')) }, (er) => say('pw', false, t(authErrorKey(er)))) }}>
              <h3>{t('acct.pwTitle')}</h3><p className="muted">{t('acct.pwNote')}</p>
              <PasswordField label={t('auth.newPassword')} testId="acct-pw" autoComplete="new-password" value={pw} onChange={setPw} meter />
              <PasswordField label={t('auth.confirmPw')} testId="acct-pw2" autoComplete="new-password" value={pw2} onChange={setPw2} />
              <Msg k="pw" /><button className="btn" data-testid="acct-pw-save">{t('acct.change')}</button>
            </form>

            <form className="auth-section auth-form" noValidate onSubmit={(e) => { e.preventDefault()
              if (!EMAIL_RE.test(newEmail)) return say('email', false, t('auth.emailBad'))
              repo.changeEmail(newEmail).then(() => { setNewEmail(''); say('email', true, t('acct.emailSent')) }, (er) => say('email', false, t(authErrorKey(er)))) }}>
              <h3>{t('acct.emailTitle')}</h3>
              <label>{t('acct.emailNew')}<input data-testid="acct-email-new" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} /></label>
              <Msg k="email" /><button className="btn" data-testid="acct-email-save">{t('acct.change')}</button>
            </form>
          </>}

          <div className="auth-section auth-form"><h3>{t('acct.sessions')}</h3><p className="muted">{t('acct.signoutAllNote')}</p>
            <button className="btn btn--ghost" data-testid="signout-all" onClick={() => void repo.signOutEverywhere().then(() => nav('/auth'))}>{t('acct.signoutAll')}</button></div>

          <div className="auth-section auth-form"><h3>{t('acct.consent')}</h3>
            <label className="pf-terms"><input data-testid="acct-marketing" type="checkbox" checked={!!me.marketingOptIn} onChange={(e) => void repo.updateProfile({ marketingOptIn: e.target.checked }).then(() => say('consent', true, t('acct.consentSaved')), (er) => say('consent', false, t(authErrorKey(er))))} /><span>{t('auth.marketing')}</span></label>
            <Msg k="consent" /></div>

          <div className="auth-section auth-form"><h3>{t('acct.danger')}</h3><p className="muted">{t('acct.deleteWarn')}</p>
            <label>{t('acct.deleteType', { nick: me.nickname })}<input data-testid="acct-delete-confirm" value={del} onChange={(e) => setDel(e.target.value)} /></label>
            <Msg k="del" />
            <button className="btn btn--danger" data-testid="acct-delete" disabled={del.trim() !== me.nickname} onClick={() => void repo.deleteAccount().then(() => nav('/auth'), (er) => say('del', false, t(authErrorKey(er))))}>{t('acct.deleteBtn')}</button></div>
        </AuthShell>
      )}
    </Gate>
  )
}
