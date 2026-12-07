import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSession } from '../data/provider'
import { useI18n } from '../i18n'

/** 로그인이 필요한 화면 */
export default function Gate({ children }: { children: ReactNode }) {
  const { t } = useI18n(); const { me, ready } = useSession()
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (me) return <>{children}</>
  return <div className="card"><p>{t('common.signInFirst')}</p><Link className="btn" to="/auth" data-testid="go-auth">{t('auth.login')}</Link></div>
}
