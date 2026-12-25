import { useState } from 'react'
import { Link } from 'react-router-dom'
import { popularsOf, shortcutsOf, useBlocks, useListingImage, useListingPath, type BlockKind } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n, type TextKey } from '../../platform/i18n'
import { EligTags } from '../../platform/listings/EligTags'
import { WageText, useRates } from '../../platform/listings/WageText'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import { factsOf, kindName, spotOf, whenText } from '../../platform/listings/factsView'
import { companyOf, isPartTime, jobCategory } from '../../platform/listings/jobInfo'
import { krText } from '../../platform/listings/krTerms'
import { KR_REGIONS } from '../../platform/listings/regions'
import { roomPriceText } from '../../platform/listings/roomInfo'
import { useFavorites } from '../../platform/listings/useFavorites'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import LangCountry from '../../platform/ui/LangCountry'
import { ago } from '../../platform/ui/ago'
import { Icon } from '../../platform/ui/icons'
import SearchBox from './SearchBox'

const POPULAR = 6
const NEW = 4
const CATS = 4
const REGIONS = 8
type Loaded = { data?: Listing[]; loading: boolean; error: Error | null; reload: () => void }
/** 첫 화면 사진 세 장: 지금 열려 있는 서비스만 건다. 새 서비스(병원·이사 등)는 실제로 열릴 때 바꾼다. */
const PHOTOS = [
  { to: '/jobs', img: '/photos/jobs/warehouse.webp', key: 'nav.jobs', pos: '42% center' },
  { to: '/jobs?type=part', img: '/photos/jobs/cafe-3.webp', key: 'jobd.part', pos: '70% 30%' },
  { to: '/living?kind=used', img: '/photos/home/used.webp', key: 'kind.used', pos: '30% center' },
]

const Head = ({ to, text }: { to: string; text: string }) => <h2 className="pc-h"><Link to={to}>{text}<i>{Icon.chevron({ size: 16 })}</i></Link></h2>

/** 인기 일자리 카드: 목록 카드와 같은 판독값(가게·직종·위치·시간·급여·채용 대상)을 쓴다. */
function JobCard({ l, title, fav, onFav, to, rates }: { l: Listing; title: string; fav: boolean; onFav: () => void; to: string; rates: ReturnType<typeof useRates> }) {
  const { t, language } = useI18n(); const tt = t as (k: string, v?: Record<string, string | number>) => string
  const img = useListingImage()(l); const f = factsOf(l); const spot = f && spotOf(l, language, tt)
  return (
    <div className="pc-job" data-testid="home-job">
      <Link to={to}>
        <i className="pc-ph" style={img ? { backgroundImage: `url(${img})` } : undefined}>{!img && Icon.briefcase({ size: 30 })}</i>
        <b>{f ? kindName(f.kind, language) : title}</b>
        <small className="pc-line"><span>{f?.shop || companyOf(l) || t('fact.noShop' as TextKey)}</span></small>
        <small className="pc-line">{Icon.pin({ size: 14 })}<span>{spot ? spot.text : krText(l.city, language) || '—'}</span></small>
        {f && <small className="pc-line"><span>{whenText(f, language, tt)}</span></small>}
        <em><WageText l={l} rates={rates} fallback={l.price || t('wage.none' as TextKey)} text={l.price} /></em>
        <span className="pc-tags">{isPartTime(l) && <span className="elig-tag jb-part">{t('jobd.part' as TextKey)}</span>}<EligTags l={l} testid="home-job-elig" /></span>
      </Link>
      <button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button>
    </div>
  )
}

/** 일자리: 직종 단추(실제 공고가 있는 직종만, 많은 순) + 카드. 못 불러오면 '없음'이 아니라 다시 시도를 보인다. */
function Jobs({ res }: { res: Loaded }) {
  const { t } = useI18n(); const { me } = useSession(); const pathOf = useListingPath(); const fav = useFavorites(); const rates = useRates(); const [cat, setCat] = useState('')
  const populars = popularsOf(useBlocks()); const def = populars[0]; const all = rankByEligibility(res.data ?? [], viewerOf(me))
  const count = new Map<string, number>(); for (const l of all) { const c = jobCategory(l).id; if (c !== 'other') count.set(c, (count.get(c) ?? 0) + 1) }
  const cats = [...count].sort((a, b) => b[1] - a[1]).slice(0, CATS).map(([c]) => c)
  const list = all.filter((l) => !cat || (cat === 'part' ? isPartTime(l) : jobCategory(l).id === cat)).slice(0, POPULAR); const tx = useJobTitles(list)
  if (!def) return null
  const chip = (id: string, text: string) => <button key={id} type="button" className={`chip${cat === id ? ' on' : ''}`} aria-pressed={cat === id} data-testid="home-cat" onClick={() => setCat(id)}>{text}</button>
  return (
    <section><Head to={def.moreTo} text={t(def.titleKey as TextKey)} />
      {res.error ? <div className="pc-none" role="alert" data-testid="home-jobs-error">{t('err.unknown')} <button type="button" onClick={res.reload}>{t('err.retry')}</button></div>
        : !res.loading && !all.length ? <div className="pc-none" data-testid="home-jobs-empty">{t('home.noJobs')} <Link to={def.newTo}>{t('home.firstPost')}</Link></div>
          : <>{all.length > 0 && <div className="pc-cats">{chip('', t('common.all'))}{all.some(isPartTime) && chip('part', t('jobd.part' as TextKey))}{cats.map((c) => chip(c, t(`jobcat.${c}` as TextKey)))}</div>}
            <div className="pc-row">{list.map((l) => <JobCard key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} rates={rates} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}</div></>}</section>
  )
}

/** 지역별 일자리: 받아 온 공고를 지역으로 센 것(많은 순). 누르면 그 지역 일자리 목록. */
function Regions({ jobs, to }: { jobs: Listing[]; to: string }) {
  const { t, language } = useI18n()
  const rows = KR_REGIONS.map((r) => [r, jobs.filter((l) => l.city === r).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, REGIONS)
  if (!rows.length) return null
  return <div className="pc-box" data-testid="home-regions"><h2>{t('home.byRegion')}</h2><div className="pc-regions">{rows.map(([r, n]) => <Link key={r} to={`${to}?city=${encodeURIComponent(r)}`}>{krText(r, language)}<b>{n}</b></Link>)}</div></div>
}

/** 우리 동네 새 글(방·중고·가게, 오른쪽 칸): 있으면 최근 글 몇 개, 없으면 올리기 안내 하나. */
function NewPosts({ kinds }: { kinds: { path: string; def: BlockKind }[] }) {
  const { t, language } = useI18n(); const pathOf = useListingPath(); const imageOf = useListingImage()
  const res = useAsync((r) => r.listings({ kinds: kinds.map((k) => k.def.id) }), [kinds.map((k) => k.def.id).join()]); const list = (res.data ?? []).slice(0, NEW)
  if (res.loading || res.error) return null
  return (
    <div className="pc-box">{list.length > 0 && <><Head to={`/${kinds[0].path}`} text={t('home.newPosts')} />{list.map((l) => { const img = imageOf(l); return (
      <Link key={l.id} to={pathOf(l)} className="pc-it" data-testid="home-new"><i style={img ? { backgroundImage: `url(${img})` } : undefined}>{!img && Icon.camera({ size: 22 })}</i>
        <span><b>{l.title}</b><small>{[t(kinds.find((k) => k.def.id === l.kind)!.def.labelKey as TextKey), krText(l.city, language), ago(l.createdAt, language)].filter(Boolean).join(' · ')}</small><em>{krText(roomPriceText(l, (k) => t(`living.deal.${k}` as TextKey)), language)}</em></span></Link>) })}</>}
      {!list.length && <div data-testid="home-new-empty"><h2>{t('home.canPost')}</h2><p>{t('home.canPostSub')}</p></div>}
      <Link to="/post" className="pc-post">{t('home.post')}</Link></div>
  )
}

/** PC 메인(대표 2026-12-25 확정 시안 '첫화면 B'): 머리 줄 → 큰 글·찾기 + 사진 세 장 → 서비스 → 일자리 + 오른쪽 칸 → 바닥글. 광장 입구는 PC 메인에서 뺐다(기능은 그대로). */
export default function HomePc() {
  const { t } = useI18n(); const { me } = useSession(); const blocks = useBlocks(); const def = popularsOf(blocks)[0]
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const kinds = popularsOf(blocks).flatMap((p) => p.kinds)
  const res = useAsync((r) => r.listings({ kinds }), [kinds.join()])
  const others = blocks.flatMap((b) => (b.kinds ?? []).filter((k) => !kinds.includes(k.id)).map((k) => ({ path: b.path, def: k })))
  return (
    <div className="pc">
      <header className="pc-top"><Link to="/" className="pc-logo">{t('app.name')}</Link>
        <nav className="pc-nav">{([['/chat', 'nav.chat'], ['/favorites', 'nav.favorites'], ['/me', 'nav.me']] as const).map(([to, k]) => <Link key={to} to={to}>{t(k)}</Link>)}</nav>
        <div className="pc-top-r"><LangCountry className="pills" /><Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 21 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
          {!me && <Link to="/auth" className="login-pill" data-testid="home-login">{t('auth.login')}</Link>}
          <Link to="/post" className="pc-write" data-testid="home-post">{Icon.plus({ size: 18 })}{t('home.post')}</Link></div></header>
      <section className="pc-hero">
        <div><h1>{t('home.pcTitle')}</h1><p>{t('home.pcSub')}</p><SearchBox wide /></div>
        <div className="pc-photos">{PHOTOS.map((p) => <Link key={p.to} to={p.to} data-testid="home-photo-link" style={{ backgroundImage: `url(${p.img})`, backgroundPosition: p.pos }}><b>{t(p.key as TextKey)}</b></Link>)}</div>
      </section>
      <nav className="pc-menus">{shortcutsOf(blocks).map((m) => <Link key={m.id} to={m.to} data-testid={`menu-${m.id}`}><span className={`mi mi-${m.id}`} />{t(m.labelKey as TextKey)}</Link>)}</nav>
      <div className="pc-cols"><ErrorBoundary><Jobs res={res} /></ErrorBoundary><aside>{others.length > 0 && <ErrorBoundary><NewPosts kinds={others} /></ErrorBoundary>}{def && <Regions jobs={res.data ?? []} to={def.moreTo} />}</aside></div>
      <footer className="pc-foot"><b>{t('app.name')}</b><Link to="/terms">{t('auth.viewTerms')}</Link><Link to="/privacy">{t('auth.viewPrivacy')}</Link></footer>
    </div>
  )
}
