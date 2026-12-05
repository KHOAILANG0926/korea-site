import { NavLink, Outlet, Link } from 'react-router-dom'
import { Suspense } from 'react'
import { COUNTRIES, LANGS, languageName, regionName, useI18n, type MsgKey } from '../i18n'
import { DB_CONNECTED, store, useStore } from '../core'
import ErrorBoundary from './ErrorBoundary'

const TABS: { to: string; key: MsgKey; icon: string }[] = [
  { to: '/jobs', key: 'nav.jobs', icon: '💼' }, { to: '/living', key: 'nav.living', icon: '🏠' },
  { to: '/plaza', key: 'nav.plaza', icon: '⛲' }, { to: '/finance', key: 'nav.finance', icon: '💱' },
  { to: '/chat', key: 'nav.chat', icon: '💬' }, { to: '/me', key: 'nav.me', icon: '👤' },
]

export default function Layout() {
  const { t, language, country, setLanguage, setCountry } = useI18n()
  const unread = useStore(() => store.unreadNotices())
  return (
    <div className="shell">
      <header className="top">
        <Link to="/" className="brand">{t('app.name')}</Link>
        <div className="lang" aria-label={t('settings.title')}>
          <select aria-label={t('settings.country')} value={country} onChange={(e) => setCountry(e.target.value)} data-testid="country-select">
            {COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}
          </select>
          <select aria-label={t('settings.language')} value={language} onChange={(e) => setLanguage(e.target.value as typeof language)} data-testid="lang-select">
            {LANGS.map((l) => <option key={l} value={l}>{languageName(l, l)}</option>)}
          </select>
          <Link to="/notices" aria-label={t('nav.notices')} className="bell">🔔{unread > 0 && <b data-testid="unread-badge">{unread}</b>}</Link>
        </div>
      </header>
      {!DB_CONNECTED && <div className="banner" data-testid="local-banner">{t('app.localMode')}</div>}
      <main className="main">
        <ErrorBoundary><Suspense fallback={<p className="muted">…</p>}><Outlet /></Suspense></ErrorBoundary>
      </main>
      <nav className="tabs">
        {TABS.map((x) => <NavLink key={x.to} to={x.to} className={({ isActive }) => (isActive ? 'on' : '')}><span>{x.icon}</span>{t(x.key)}</NavLink>)}
      </nav>
    </div>
  )
}
