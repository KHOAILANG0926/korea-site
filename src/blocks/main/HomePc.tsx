import { Link } from 'react-router-dom'
import { popularsOf, shortcutsOf, useBlocks, useListingImage, useListingPath, type BlockKind } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n, type TextKey } from '../../platform/i18n'
import { EligTags } from '../../platform/listings/EligTags'
import { WageText, useRates } from '../../platform/listings/WageText'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import { factsOf, kindName, spotOf, whenText } from '../../platform/listings/factsView'
import { companyOf, isPartTime } from '../../platform/listings/jobInfo'
import { krText } from '../../platform/listings/krTerms'
import { roomPriceText } from '../../platform/listings/roomInfo'
import { useFavorites } from '../../platform/listings/useFavorites'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { DESIGN } from '../../platform/theme/designAssets'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import LangCountry from '../../platform/ui/LangCountry'
import { ago } from '../../platform/ui/ago'
import { Icon } from '../../platform/ui/icons'
import SearchBox from './SearchBox'

const POPULAR = 8
const NEW = 3

const Head = ({ to, text }: { to: string; text: string }) => <h2 className="pc-h"><Link to={to}>{text}<i>{Icon.chevron({ size: 16 })}</i></Link></h2>

/** 인기 일자리 카드: 목록 카드와 같은 판독값(가게·직종·위치·시간·급여·채용 대상)을 쓴다. */
function JobCard({ l, title, fav, onFav, to, rates }: { l: Listing; title: string; fav: boolean; onFav: () => void; to: string; rates: ReturnType<typeof useRates> }) {
  const { t, language } = useI18n(); const tt = t as (k: string, v?: Record<string, string | number>) => string
  const img = useListingImage()(l); const f = factsOf(l); const spot = f && spotOf(l, language, tt)
  return (
    <div className="pc-job" data-testid="home-job">
      <Link to={to}>
        <span className="pc-job-h"><span><b>{f ? kindName(f.kind, language) : title}</b><small>{f?.shop || companyOf(l) || t('fact.noShop' as TextKey)}</small></span>
          <i style={img ? { backgroundImage: `url(${img})` } : undefined}>{!img && Icon.briefcase({ size: 24 })}</i></span>
        <em><WageText l={l} rates={rates} fallback={l.price || t('wage.none' as TextKey)} text={l.price} /></em>
        <small className="pc-line">{Icon.pin({ size: 14 })}<span>{spot ? spot.text : krText(l.city, language) || '—'}</span></small>
        {f && <small className="pc-line"><span>{whenText(f, language, tt)}</span></small>}
        <span className="pc-tags">{isPartTime(l) && <span className="elig-tag jb-part">{t('jobd.part' as TextKey)}</span>}<EligTags l={l} testid="home-job-elig" /></span>
      </Link>
      <button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button>
    </div>
  )
}

/** 우리 동네 새 글(방·중고·가게): 0개 = 올리기 안내 한 줄, 몇 개 = 섞어서 한 줄 + 글 올리기 칸, 종류마다 3개 이상 = 종류별 세 칸. */
function NewPosts({ kinds }: { kinds: { path: string; def: BlockKind }[] }) {
  const { t, language } = useI18n(); const pathOf = useListingPath(); const imageOf = useListingImage()
  const res = useAsync((r) => r.listings({ kinds: kinds.map((k) => k.def.id) }), [kinds.map((k) => k.def.id).join()]); const all = res.data ?? []
  const card = (l: Listing) => ({ to: pathOf(l), img: imageOf(l), sub: [krText(l.city, language), ago(l.createdAt, language)].filter(Boolean).join(' · '), price: krText(roomPriceText(l, (k) => t(`living.deal.${k}` as TextKey)), language) })
  const pic = (img: string | null) => ({ style: img ? { backgroundImage: `url(${img})` } : undefined })
  if (res.loading || res.error) return null
  if (!all.length) return <div className="pc-band" data-testid="home-new-empty"><span><b>{t('home.canPost')}</b><small>{t('home.canPostSub')}</small></span><Link to="/post" className="btn">{t('home.post')}</Link></div>
  const per = kinds.map((k) => ({ ...k, rows: all.filter((l) => l.kind === k.def.id).slice(0, NEW) }))
  if (per.length === 3 && per.every((k) => k.rows.length === NEW)) return (
    <div className="pc-pans">{per.map((k) => <section key={k.def.id} className="pc-pan"><Head to={`/${k.path}?kind=${k.def.id}`} text={t((k.def.newKey ?? k.def.labelKey) as TextKey)} />
      {k.rows.map((l) => { const c = card(l); return <Link key={l.id} to={c.to} className="pc-it" data-testid="home-new"><i {...pic(c.img)}>{!c.img && Icon.camera({ size: 22 })}</i><span><b>{l.title}</b><small>{c.sub}</small><em>{c.price}</em></span></Link> })}</section>)}</div>)
  return (
    <><Head to={`/${kinds[0].path}`} text={t('home.newPosts')} />
      <div className="pc-row" data-n={Math.min(NEW, all.length)}>{all.slice(0, NEW).map((l) => { const c = card(l); return (
        <Link key={l.id} to={c.to} className="pc-new" data-testid="home-new"><i {...pic(c.img)}>{!c.img && Icon.camera({ size: 26 })}<span>{t(kinds.find((k) => k.def.id === l.kind)!.def.labelKey as TextKey)}</span></i><b>{l.title}</b><small>{c.sub}</small><em>{c.price}</em></Link>) })}
        <Link to="/post" className="pc-add">{Icon.plus({ size: 34 })}<b>{t('home.postToo')}</b><small>{t('home.postWhat')}</small></Link></div></>
  )
}

/** PC 메인(대표 2026-12-25 확정 시안 '구성7 흰 배경'): 메뉴·검색 → 광장 → 일자리 → 우리 동네 새 글. 같은 입구를 두 번 두지 않는다. */
export default function HomePc() {
  const { t } = useI18n(); const { me } = useSession(); const blocks = useBlocks(); const pathOf = useListingPath(); const fav = useFavorites(); const rates = useRates()
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const populars = popularsOf(blocks); const def = populars[0]; const kinds = populars.flatMap((p) => p.kinds)
  const others = blocks.flatMap((b) => (b.kinds ?? []).filter((k) => !kinds.includes(k.id)).map((k) => ({ path: b.path, def: k })))
  const res = useAsync((r) => r.listings({ kinds }), [kinds.join()])
  const list = rankByEligibility(res.data ?? [], viewerOf(me)).slice(0, POPULAR); const tx = useJobTitles(list)
  return (
    <div className="pc">
      <header className="pc-top"><Link to="/" className="pc-logo">{t('app.name').replace(/\s*\(.*\)/, '')}</Link>
        <div className="pc-top-r"><LangCountry className="pills" /><Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 21 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
          {!me && <Link to="/auth" className="login-pill" data-testid="home-login">{t('auth.login')}</Link>}
          <Link to="/finance" className="remit" data-testid="svc-finance">{Icon.swap({ size: 18 })} {t('nav.remit')}</Link></div></header>
      <h1>{t('home.ask')}</h1>
      <nav className="pc-menus">{shortcutsOf(blocks).map((m) => <Link key={m.id} to={m.to} data-testid={`menu-${m.id}`}><span className={`mi mi-${m.id}`} />{t(m.labelKey as TextKey)}</Link>)}</nav>
      <div className="pc-search"><SearchBox wide /></div>
      <Link to="/plaza" className="pc-plaza" data-testid="svc-plaza" style={{ backgroundImage: `url(${DESIGN.mainBackdrop})` }}>
        <span className="pc-enter">{t('home.enterPlaza')} {Icon.chevron({ size: 16 })}</span>
        {(['b1', 'b2'] as const).map((k, i) => <span key={k} className={`bubble bubble-${i + 1} pc-bubble-${i + 1}`} aria-hidden="true">{t(`home.${k}`)}</span>)}
      </Link>
      {def && <ErrorBoundary><Head to={def.moreTo} text={t(def.titleKey as TextKey)} />
        {!res.loading && !list.length ? <div className="pc-none" data-testid="home-jobs-empty">{t('home.noJobs')} <Link to={def.newTo}>{t('home.firstPost')}</Link></div>
          : <div className="pc-row">{list.map((l) => <JobCard key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} rates={rates} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}</div>}</ErrorBoundary>}
      {others.length > 0 && <ErrorBoundary><NewPosts kinds={others} /></ErrorBoundary>}
    </div>
  )
}
