import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useBlocks, type SearchHit } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { DESIGN } from '../../platform/theme/designAssets'
import LangCountry from '../../platform/ui/LangCountry'
import { Icon } from '../../platform/ui/icons'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'

const ASSET = DESIGN.mainBackdrop

function JobCard({ l, fav, onFav }: { l: Listing; fav: boolean; onFav: () => void }) {
  return (
    <div className="jcard" data-testid="home-job">
      <Link to={`/jobs/${l.id}`} className="jlink">
        <div className="jphoto" style={l.imageUrl ? { backgroundImage: `url(${l.imageUrl})` } : undefined}>{!l.imageUrl && Icon.briefcase({ size: 30 })}</div>
        <b>{l.title}</b><small>{Icon.pin({ size: 12 })} {l.city || '—'}</small>
      </Link>
      <div className="jfoot"><em>{l.price || ''}</em><button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button></div>
    </div>
  )
}

function RecCard({ to, icon, title, sub, item, newTo, newText, tone }: { to: string; icon: ReactNode; title: string; sub: string; item?: Listing; newTo: string; newText: string; tone: 'shop' | 'room' }) {
  return (
    <div className={`rcard rcard--${tone}${item?.imageUrl ? ' has-img' : ''}`} style={item?.imageUrl ? { backgroundImage: `url(${item.imageUrl})` } : undefined} data-testid="home-rec">
      {!item && <Link to={newTo} className="rnew" data-testid="home-rec-new">+ {newText}</Link>}
      <Link to={item ? `/living/${item.id}` : to} className="rlabel">{icon}<span><b>{item ? item.title : title}</b><small>{item ? `${item.city} · ${item.price}` : sub}</small></span></Link>
    </div>
  )
}

export function Home() {
  const { t, language } = useI18n(); const nav = useNavigate(); const repo = useRepo(); const { me } = useSession(); const [q, setQ] = useState(''); const [note, setNote] = useState('')
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const jobs = useAsync((r) => r.listings({ kinds: ['job'] }), []); const shops = useAsync((r) => r.listings({ kinds: ['shop'] }), []); const rooms = useAsync((r) => r.listings({ kinds: ['room'] }), [])
  const favs = useAsync(async (r) => (me ? r.favoriteIds() : []), [me?.id]).data ?? []
  const toggleFav = (id: string) => { if (!me) { nav('/auth'); return } void repo.toggleFavorite(`listing:${id}`) }
  const go = (v: string) => { if (v.trim()) nav(`/search?q=${encodeURIComponent(v.trim())}`) }
  const voice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition
    if (!SR) { setNote(t('home.voiceNo')); return }
    const r = new SR(); r.lang = language === 'vi' ? 'vi-VN' : language === 'en' ? 'en-US' : 'ko-KR'
    r.onresult = (e: any) => { const v = e.results?.[0]?.[0]?.transcript ?? ''; setQ(v); go(v) }
    r.onerror = () => setNote(t('home.voiceNo')); r.start()
  }
  const menus = [
    { to: '/jobs', icon: Icon.briefcase({ size: 30 }), label: t('nav.jobs'), id: 'jobs' },
    { to: '/living', icon: Icon.home({ size: 30 }), label: t('nav.living'), id: 'living' },
    { to: '/living?kind=used', icon: Icon.bag({ size: 30 }), label: t('kind.used'), id: 'used' },
    { to: '/living?kind=room', icon: Icon.bed({ size: 30 }), label: t('kind.room'), id: 'room' },
  ]
  return (
    <div className="home">
      <section className="hero" style={ASSET ? { backgroundImage: `url(${ASSET})` } : undefined}>
        <Link to="/plaza" className="plaza-hit" aria-label={t('nav.plaza')} data-testid="svc-plaza" />
        <div className="bubbles" aria-hidden="true">{(['b1', 'b2', 'b3'] as const).map((k, i) => <span key={k} className={`bubble bubble-${i + 1}`} data-testid="plaza-bubble">{t(`home.${k}`)}</span>)}</div>
        <div className="hero-top">
          <div className="hero-bar">
            <LangCountry className="pills" />
            <div className="hero-right">
              <Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
              {!me && <Link to="/auth" className="login-pill" data-testid="home-login">{t('auth.login')}</Link>}
              <Link to="/finance" className="remit" data-testid="svc-finance">{Icon.swap({ size: 20 })} {t('nav.remit')}</Link>
            </div>
          </div>
          <h1 className="ask">{t('home.ask')}</h1>
          <form className="sbar" onSubmit={(e) => { e.preventDefault(); go(q) }}>
            <span className="s-ic">{Icon.search({ size: 22 })}</span>
            <input data-testid="home-search" placeholder={t('home.ph')} value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="ic" aria-label={t('home.photo')} data-testid="home-photo" onClick={() => setNote(t('home.photoSoon'))}>{Icon.camera({ size: 24 })}</button>
            <button type="button" className="ic" aria-label={t('home.voice')} data-testid="home-voice" onClick={voice}>{Icon.mic({ size: 24 })}</button>
            <button className="sr-only" data-testid="home-search-btn">{t('home.search')}</button>
          </form>
          {note && <p className="hero-note" data-testid="home-note">{note}</p>}
          <div className="menus">{menus.map((m) => <Link key={m.id} to={m.to} className="menu" data-testid={`menu-${m.id}`}><span className={`mi mi-${m.id}`}>{m.icon}</span>{m.label}</Link>)}</div>
          <Link to="/plaza" className="plaza-pill"><span className="pp"><span className="pp-ic">{Icon.users({ size: 18 })}</span>{t('nav.plaza')}<span className="pp-go">{Icon.chevron({ size: 16 })}</span></span></Link>
        </div>
      </section>
      <section className="sheet">
        <div className="sec-h"><h2>{t('home.popular')}</h2><Link to="/jobs">{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
        {(() => {
          const list = (jobs.data ?? []).slice(0, 3); const none = list.length === 0 && !jobs.loading
          return (
            <div className="jrow" data-testid={none ? 'home-jobs-empty' : undefined}>
              {list.map((l) => <JobCard key={l.id} l={l} fav={favs.includes(`listing:${l.id}`)} onFav={() => toggleFav(l.id)} />)}
              {Array.from({ length: 3 - list.length }, (_, i) => (
                <Link key={`slot${i}`} to="/jobs/new" className="jcard jslot" aria-label={t('home.firstPost')}>
                  <div className="jphoto">{Icon.briefcase({ size: 30 })}</div>
                  <small>{list.length === 0 && i === 0 ? t('home.noJobs') : ''}</small>
                  <span className="jslot-cta">+ {t('nav.post')}</span>
                </Link>
              ))}
            </div>
          )
        })()}
        <div className="sec-h"><h2>{t('home.recommend')}</h2><Link to="/living">{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
        <div className="rrow">
          <RecCard to="/living?kind=shop" icon={Icon.bag({ size: 26 })} title={t('home.recShop')} sub={t('home.recShopSub')} item={(shops.data ?? [])[0]} newTo="/living/new" newText={t('home.firstPost')} tone="shop" />
          <RecCard to="/living?kind=room" icon={Icon.home({ size: 26 })} title={t('home.recRoom')} sub={t('home.recRoomSub')} item={(rooms.data ?? [])[0]} newTo="/living/new" newText={t('home.firstPost')} tone="room" />
        </div>
      </section>
    </div>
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
