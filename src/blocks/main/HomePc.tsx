import { Suspense } from 'react'
import { Link } from 'react-router-dom'
import { picksOf, popularsOf, useBlocks, useListingImage, useListingPath, type PickDef } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n, type TextKey } from '../../platform/i18n'
import { EligTags } from '../../platform/listings/EligTags'
import { WageText, useRates } from '../../platform/listings/WageText'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import { factsOf, kindName, spotOf, whenText } from '../../platform/listings/factsView'
import { companyOf, isPartTime } from '../../platform/listings/jobInfo'
import { krText } from '../../platform/listings/krTerms'
import { useFavorites } from '../../platform/listings/useFavorites'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { DESIGN } from '../../platform/theme/designAssets'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import LangCountry from '../../platform/ui/LangCountry'
import { Icon } from '../../platform/ui/icons'
import { lazyRetry } from '../../platform/ui/lazyRetry'
import SearchBox from './SearchBox'

const ListingMap = lazyRetry(() => import('../../platform/geo/ListingMap'))
const POPULAR = 6

/** 인기 일자리 카드: 목록 카드와 같은 판독값(가게·직종·위치·시간·급여·채용 대상)을 쓴다. */
function JobRow({ l, title, fav, onFav, to, rates }: { l: Listing; title: string; fav: boolean; onFav: () => void; to: string; rates: ReturnType<typeof useRates> }) {
  const { t, language } = useI18n(); const tt = t as (k: string, v?: Record<string, string | number>) => string
  const img = useListingImage()(l); const f = factsOf(l); const spot = f && spotOf(l, language, tt)
  return (
    <div className="pc-job" data-testid="home-job">
      <Link to={to}>
        <i style={img ? { backgroundImage: `url(${img})` } : undefined}>{!img && Icon.briefcase({ size: 30 })}</i>
        <span className="pc-job-t">
          <small>{f?.shop || companyOf(l) || t('fact.noShop' as TextKey)}</small>
          <b>{f ? kindName(f.kind, language) : title}</b>
          <small>{Icon.pin({ size: 13 })}<span>{spot ? spot.text : krText(l.city, language) || '—'}</span></small>
          {f && <small><span>{whenText(f, language, tt)}</span></small>}
          <em><WageText l={l} rates={rates} fallback={l.price || t('wage.none' as TextKey)} text={l.price} /></em>
          <span className="pc-tags">{isPartTime(l) && <span className="elig-tag jb-part">{t('jobd.part' as TextKey)}</span>}<EligTags l={l} testid="home-job-elig" /></span>
        </span>
      </Link>
      <button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button>
    </div>
  )
}

/** 오늘의 추천 한 줄: 최신 글이 있으면 그 글, 없으면 등록 안내. */
function PickRow({ pick, pic }: { pick: PickDef; pic: string }) {
  const { t, language } = useI18n(); const pathOf = useListingPath(); const imageOf = useListingImage()
  const item = useAsync((r) => r.listings({ kinds: [pick.kind] }), [pick.kind]).data?.[0]; const img = item && imageOf(item)
  return (
    <div className="pc-pick" data-testid="home-rec">
      <Link to={item ? pathOf(item) : pick.to}><i className={img ? 'photo' : `mi mi-${pic}`} style={img ? { backgroundImage: `url(${img})` } : undefined} />
        <span><b>{item ? item.title : t(pick.labelKey as TextKey)}</b><small>{item ? [krText(item.city, language), krText(item.price, language)].filter(Boolean).join(' · ') : t(pick.subKey as TextKey)}</small></span></Link>
      {!item && <Link to={pick.newTo} className="pc-soft" data-testid="home-rec-new">{t('home.post')}</Link>}
    </div>
  )
}

/** PC 메인(대표 2026-12-25 확정 시안: 당근식 두 칸). 왼쪽 = 광장·메뉴·일자리, 오른쪽 = 로그인·지도·추천·송금. */
export default function HomePc() {
  const { t } = useI18n(); const { me } = useSession(); const blocks = useBlocks(); const pathOf = useListingPath(); const fav = useFavorites(); const rates = useRates()
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const populars = popularsOf(blocks); const def = populars[0]; const kinds = populars.flatMap((p) => p.kinds)
  const res = useAsync((r) => r.listings({ kinds }), [kinds.join()]); const all = res.data ?? []
  const list = rankByEligibility(all, viewerOf(me)).slice(0, POPULAR); const tx = useJobTitles(all)
  const menus = blocks.flatMap((b) => b.shortcuts ?? []).filter((m) => m.pc).sort((a, b) => a.pc!.order - b.pc!.order).slice(0, 4)
  return (
    <div className="pc">
      <header className="pc-top"><div className="pc-search"><Link to="/" className="pc-logo">{t('app.name').replace(/\s*\(.*\)/, '')}</Link><SearchBox /></div>
        <div className="pc-top-r"><LangCountry className="pills" /><Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 21 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link></div></header>
      <div className="pc-col">
        <Link to="/plaza" className="pc-hero" data-testid="svc-plaza" style={{ backgroundImage: `linear-gradient(90deg,rgba(40,24,12,.72),rgba(40,24,12,.25) 48%,transparent 70%),url(${DESIGN.mainBackdrop})` }}>
          <h1>{t('home.ask')}</h1><span className="pc-enter">{t('home.enterPlaza')} {Icon.chevron({ size: 16 })}</span>
          {(['b1', 'b2'] as const).map((k, i) => <span key={k} className={`bubble pc-bubble-${i + 1}`} aria-hidden="true">{t(`home.${k}`)}</span>)}
        </Link>
        <nav className="pc-menus">{menus.map((m) => (
          <div key={m.id} className="pc-card pc-menu"><Link to={m.to} data-testid={`menu-${m.id}`}><span className={`mi mi-${m.id}`} /><b>{t(m.labelKey as TextKey)}</b></Link>
            <p>{m.pc!.links.map((k) => { const n = k.count && res.data ? all.filter((l) => l.kind === k.count!.kind && (k.count!.only?.(l) ?? true)).length : 0
              return <Link key={k.to} to={k.to}>{t(k.labelKey as TextKey)}{n > 0 && ` ${n}`}</Link> })}</p></div>))}</nav>
        {def && <ErrorBoundary>
          <h2 className="pc-h"><span>{t(def.titleKey as TextKey)}</span><Link to={def.moreTo}>{t('home.more')} {Icon.chevron({ size: 14 })}</Link></h2>
          {!res.loading && !list.length ? <div className="pc-card pc-none" data-testid="home-jobs-empty">{t('home.noJobs')} <Link to={def.newTo} className="pc-soft">{t('home.firstPost')}</Link></div>
            : <div className="pc-jobs">{list.map((l) => <JobRow key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} rates={rates} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}</div>}
        </ErrorBoundary>}
      </div>
      <div className="pc-col">
        <div className="pc-card pc-login"><b>{me ? me.nickname : t('home.loginNote')}</b>
          <p>{me ? <Link to="/me" className="btn">{t('nav.me')}</Link> : <Link to="/auth" className="btn" data-testid="home-login">{t('auth.login')}</Link>}<Link to="/post" className="pc-soft">{t('home.post')}</Link></p></div>
        {def && all.length > 0 && <ErrorBoundary><Link to={def.moreTo} className="pc-card pc-map" data-testid="home-map">
          <div {...{ inert: '' }} aria-hidden="true"><Suspense fallback={<div className="lb-map" />}><ListingMap items={all.map((l) => ({ ...l, title: tx(l.title), near: !!l.attrs.near }))} focus="" onPick={() => undefined} /></Suspense></div>
          <span><b>{t('home.map')}</b>{Icon.chevron({ size: 18 })}</span></Link></ErrorBoundary>}
        <ErrorBoundary><h2 className="pc-h"><span>{t('home.recommend')}</span></h2>
          <div className="pc-card">{picksOf(blocks).map((p) => <PickRow key={p.id} pick={p} pic={p.tone === 'shop' ? 'living' : 'room'} />)}</div></ErrorBoundary>
        <Link to="/finance" className="pc-card pc-fin" data-testid="svc-finance"><i>{Icon.swap({ size: 21 })}</i><b>{t('nav.finance')}</b><small>{t('home.soon')}</small></Link>
      </div>
    </div>
  )
}
