import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useBlocks, type SearchHit } from '../../platform/blocks'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'

export function Home() {
  const { t } = useI18n(); const nav = useNavigate(); const [q, setQ] = useState(''); const { me } = useSession()
  const blocks = useBlocks().filter((b) => ['jobs', 'living', 'plaza', 'finance'].includes(b.id))
  return (
    <section>
      <h1>{t('home.title')}</h1>
      <form className="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`) }}>
        <input data-testid="home-search" placeholder={t('home.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button data-testid="home-search-btn">{t('home.search')}</button>
      </form>
      <div className="grid">{blocks.map((b) => <Link key={b.id} className="svc" to={`/${b.path}`} data-testid={`svc-${b.id}`}><b>{b.icon} {t(b.labelKey)}</b><small>{t(`home.${b.id}.d` as 'home.jobs.d')}</small></Link>)}</div>
      <div className="row shortcuts">
        <Link to="/favorites">♡ {t('nav.favorites')}</Link><Link to="/post">＋ {t('nav.post')}</Link><Link to="/notices">🔔 {t('nav.notices')}</Link>
        {!me && <Link to="/auth" className="btn" data-testid="home-login">{t('auth.login')}</Link>}
      </div>
    </section>
  )
}

/** 통합 검색: 각 서비스 블록이 자기 결과를 낸다(BlockDef.search). 한 서비스가 실패해도 나머지는 보인다. */
export function Search() {
  const { t } = useI18n(); const [p] = useSearchParams(); const q = p.get('q') ?? ''; const blocks = useBlocks()
  const res = useAsync(async (repo) => {
    const parts = await Promise.allSettled(blocks.filter((b) => b.search).map(async (b) => ({ block: b, hits: await b.search!(repo, q) })))
    return parts.flatMap((x) => (x.status === 'fulfilled' && x.value.hits.length ? [x.value] : [])) as { block: (typeof blocks)[number]; hits: SearchHit[] }[]
  }, [q, blocks.length])
  return (
    <section>
      <h2>“{q}”</h2>
      {!res.loading && (res.data ?? []).length === 0 && <p className="muted" data-testid="search-empty">{t('search.empty')}</p>}
      {(res.data ?? []).map(({ block, hits }) => <div key={block.id}><h3>{block.icon} {t(block.labelKey)}</h3><ul className="list">{hits.map((h) => <li key={block.id + h.id}><Link to={h.to} data-testid="search-hit">{h.title}</Link><small>{h.subtitle}</small></li>)}</ul></div>)}
    </section>
  )
}

export function PostChooser() {
  const { t } = useI18n()
  return <section><h2>{t('post.choose')}</h2><div className="grid"><Link className="svc" to="/jobs/new">💼 {t('kind.job')}</Link><Link className="svc" to="/living/new">🏠 {t('living.title')}</Link></div></section>
}
