import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { picksOf, popularOf, postEntriesOf, shortcutsOf, useBlocks, useListingPath, type PickDef, type SearchHit } from '../../platform/blocks'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import { useFavorites } from '../../platform/listings/useFavorites'
import type { Listing } from '../../platform/data/types'
import { DESIGN } from '../../platform/theme/designAssets'
import LangCountry from '../../platform/ui/LangCountry'
import { Icon } from '../../platform/ui/icons'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'

const ASSET = DESIGN.mainBackdrop

function JobCard({ l, fav, onFav, to }: { l: Listing; fav: boolean; onFav: () => void; to: string }) {
  return (
    <div className="jcard" data-testid="home-job">
      <Link to={to} className="jlink">
        <div className="jphoto" style={l.imageUrl ? { backgroundImage: `url(${l.imageUrl})` } : undefined}>{!l.imageUrl && Icon.briefcase({ size: 30 })}</div>
        <b>{l.title}</b><small>{Icon.pin({ size: 12 })} {l.city || '—'}</small>
      </Link>
      <div className="jfoot"><em>{l.price || ''}</em><button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button></div>
    </div>
  )
}

/** '지금 인기 있는' 영역: 블록이 popular로 알린 종류의 최신 등록물 3개 + 빈 자리. */
function PopularSection({ def }: { def: NonNullable<ReturnType<typeof popularOf>> }) {
  const { t } = useI18n(); const fav = useFavorites(); const pathOf = useListingPath()
  const jobs = useAsync((r) => r.listings({ kinds: def.kinds }), [def.kinds.join()])
  const list = (jobs.data ?? []).slice(0, 3); const none = list.length === 0 && !jobs.loading
  return (
    <>
      <div className="sec-h"><h2>{t(def.titleKey)}</h2><Link to={def.moreTo}>{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
      <div className="jrow" data-testid={none ? 'home-jobs-empty' : undefined}>
        {list.map((l) => <JobCard key={l.id} l={l} to={pathOf(l)} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}
        {Array.from({ length: 3 - list.length }, (_, i) => (
          <Link key={`slot${i}`} to={def.newTo} className="jcard jslot" aria-label={t('home.firstPost')}>
            <div className="jphoto">{Icon.briefcase({ size: 30 })}</div>
            <small>{list.length === 0 && i === 0 ? t('home.noJobs') : ''}</small>
            <span className="jslot-cta">+ {t('nav.post')}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

function RecCard({ pick }: { pick: PickDef }) {
  const { t } = useI18n(); const pathOf = useListingPath()
  const item = useAsync((r) => r.listings({ kinds: [pick.kind] }), [pick.kind]).data?.[0]
  return (
    <div className={`rcard rcard--${pick.tone}${item?.imageUrl ? ' has-img' : ''}`} style={item?.imageUrl ? { backgroundImage: `url(${item.imageUrl})` } : undefined} data-testid="home-rec">
      {!item && <Link to={pick.newTo} className="rnew" data-testid="home-rec-new">+ {t('home.firstPost')}</Link>}
      <Link to={item ? pathOf(item) : pick.to} className="rlabel">{Icon[pick.icon]({ size: 26 })}<span><b>{item ? item.title : t(pick.labelKey)}</b><small>{item ? `${item.city} · ${item.price}` : t(pick.subKey)}</small></span></Link>
    </div>
  )
}

export function Home() {
  const { t, language } = useI18n(); const nav = useNavigate(); const { me } = useSession(); const blocks = useBlocks(); const [q, setQ] = useState(''); const [note, setNote] = useState('')
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const go = (v: string) => { if (v.trim()) nav(`/search?q=${encodeURIComponent(v.trim())}`) }
  const voice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition
    if (!SR) { setNote(t('home.voiceNo')); return }
    const r = new SR(); r.lang = language === 'vi' ? 'vi-VN' : language === 'en' ? 'en-US' : 'ko-KR'
    r.onresult = (e: any) => { const v = e.results?.[0]?.[0]?.transcript ?? ''; setQ(v); go(v) }
    r.onerror = () => setNote(t('home.voiceNo')); r.start()
  }
  const menus = shortcutsOf(blocks).map((m) => ({ ...m, icon: Icon[m.icon]({ size: 30 }), label: t(m.labelKey) }))
  const popular = popularOf(blocks); const picks = picksOf(blocks)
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
        </div>
      </section>
      <section className="sheet">
        {popular && <ErrorBoundary><PopularSection def={popular} /></ErrorBoundary>}
        {picks.length > 0 && <ErrorBoundary>
          <div className="sec-h"><h2>{t('home.recommend')}</h2><Link to={picks[0].to.split('?')[0]}>{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
          <div className="rrow">{picks.map((p) => <RecCard key={p.id} pick={p} />)}</div>
        </ErrorBoundary>}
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
  const { t } = useI18n(); const entries = postEntriesOf(useBlocks())
  return <section><h2>{t('post.choose')}</h2><div className="grid">{entries.map((e) => <Link key={e.to} className="svc" to={e.to}>{e.icon} {t(e.labelKey)}</Link>)}</div></section>
}
