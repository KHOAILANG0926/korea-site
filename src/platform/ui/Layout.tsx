import { NavLink, Outlet, Link } from 'react-router-dom'
import { Suspense } from 'react'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../i18n'
import { useBlocks } from '../blocks'
import { useAsync, useRepo, useSession } from '../data/provider'
import ErrorBoundary from './ErrorBoundary'

export default function Layout() {
  const { t, language, country, setLanguage, setCountry } = useI18n()
  const repo = useRepo(); const blocks = useBlocks(); const { me } = useSession()
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  return (
    <div className="shell">
      <header className="top">
        <Link to="/" className="brand">{t('app.name')}</Link>
        <div className="lang">
          <select aria-label={t('settings.country')} value={country} onChange={(e) => setCountry(e.target.value)} data-testid="country-select">
            {COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}
          </select>
          <select aria-label={t('settings.language')} value={language} onChange={(e) => setLanguage(e.target.value as typeof language)} data-testid="lang-select">
            {LANGS.map((l) => <option key={l} value={l}>{languageName(l, l)}</option>)}
          </select>
          <Link to="/notices" aria-label={t('nav.notices')} className="bell">🔔{unread > 0 && <b data-testid="unread-badge">{unread}</b>}</Link>
        </div>
      </header>
      {repo.mode === 'local' && <div className="banner" data-testid="local-banner">{t('app.localMode')}</div>}
      <main className="main">
        <ErrorBoundary><Suspense fallback={<p className="muted">{t('common.loading')}</p>}><Outlet /></Suspense></ErrorBoundary>
      </main>
      <nav className="tabs" style={{ gridTemplateColumns: `repeat(${blocks.filter((b) => b.tab).length}, 1fr)` }}>
        {blocks.filter((b) => b.tab).map((b) => <NavLink key={b.id} to={`/${b.path}`} className={({ isActive }) => (isActive ? 'on' : '')} data-testid={`tab-${b.id}`}><span>{b.icon}</span>{t(b.labelKey)}</NavLink>)}
      </nav>
    </div>
  )
}
