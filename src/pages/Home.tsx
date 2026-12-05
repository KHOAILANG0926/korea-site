import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { store, useStore } from '../core'
import { useI18n } from '../i18n'

export default function Home() {
  const { t } = useI18n(); const nav = useNavigate(); const [q, setQ] = useState('')
  const me = useStore(() => store.me())
  return (
    <section>
      <h1>{t('home.title')}</h1>
      <form className="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`) }}>
        <input data-testid="home-search" placeholder={t('home.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button>{t('home.search')}</button>
      </form>
      <div className="grid">
        <Link className="svc" to="/jobs"><b>💼 {t('nav.jobs')}</b><small>{t('home.jobs.d')}</small></Link>
        <Link className="svc" to="/living"><b>🏠 {t('nav.living')}</b><small>{t('home.living.d')}</small></Link>
        <Link className="svc" to="/plaza"><b>⛲ {t('nav.plaza')}</b><small>{t('home.plaza.d')}</small></Link>
        <Link className="svc" to="/finance"><b>💱 {t('nav.finance')}</b><small>{t('home.finance.d')}</small></Link>
      </div>
      <div className="row shortcuts">
        <Link to="/favorites">♡ {t('nav.favorites')}</Link><Link to="/post">＋ {t('nav.post')}</Link><Link to="/notices">🔔 {t('nav.notices')}</Link>
        {!me && <Link to="/auth" className="btn">{t('auth.signup')}</Link>}
      </div>
    </section>
  )
}
