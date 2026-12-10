import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useRepo } from '../data/provider'
import { useI18n } from '../i18n'
import AuthShell from './AuthShell'

/** Zalo 동의 화면에서 돌아오는 곳(JOBI ZaloCallback 재사용). 성공하면 로그인 상태로 원래 화면으로 간다. */
export default function ZaloCallback() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const [sp] = useSearchParams(); const [bad, setBad] = useState(false)
  useEffect(() => {
    if (!repo.zalo) { setBad(true); return }
    repo.zalo.finish(sp.get('code'), sp.get('state')).then((to) => nav(to || '/', { replace: true }), () => setBad(true))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AuthShell logo={false}>
      <div className="auth-center">{bad ? <><p className="auth-msg" role="alert" data-testid="zalo-bad">{t('auth.zaloFail')}</p><button className="btn btn--wide" onClick={() => nav('/auth')}>{t('auth.back')}</button></> : <p className="muted">{t('auth.zaloWait')}</p>}</div>
    </AuthShell>
  )
}
