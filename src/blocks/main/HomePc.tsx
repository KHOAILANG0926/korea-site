import { useState } from 'react'
import { Link } from 'react-router-dom'
import { popularsOf, useBlocks, useListingImage, useListingPath } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n, type TextKey } from '../../platform/i18n'
import { EligTags } from '../../platform/listings/EligTags'
import { WageText, useRates } from '../../platform/listings/WageText'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import { factsOf, kindName, spotOf, whenText } from '../../platform/listings/factsView'
import { companyOf, isPartTime, jobCategory } from '../../platform/listings/jobInfo'
import { krText } from '../../platform/listings/krTerms'
import { useFavorites } from '../../platform/listings/useFavorites'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import LangCountry from '../../platform/ui/LangCountry'
import { Icon } from '../../platform/ui/icons'
import { PcIcon, PcIconDefs } from './PcIcons'
import SearchBox from './SearchBox'
import { pcText, type PcKey } from './pcText'
import { linkOf } from './services'

const POPULAR = 6
const CATS = 4
type Loaded = { data?: Listing[]; loading: boolean; error: Error | null; reload: () => void }
const INFO: PcKey[] = ['qna', 'tips', 'reviews', 'events', 'ads']
const NAV: PcKey[] = ['jobs', 'room', 'used', 'phone', 'remit', 'move', 'clean', 'hospital', 'visa', 'korean', 'flight', 'car', 'shop']
const PHOTOS: { id: PcKey; img: string; pos: string }[] = [{ id: 'jobs', img: '/photos/jobs/warehouse.webp', pos: '42% center' }, { id: 'hospital', img: '/photos/jobs/nurse.webp', pos: 'right center' }, { id: 'move', img: '/photos/home/used.webp', pos: '30% center' }]
/** 그림 메뉴 세 묶음. 3D 그림이 있는 것은 그 그림(mi-*), 나머지는 PcIcon. */
const GROUPS: { t: PcKey; ids: PcKey[] }[] = [{ t: 'gWork', ids: ['jobs', 'part'] }, { t: 'gHome', ids: ['room', 'used', 'shop'] }, { t: 'gLife', ids: ['phone', 'remit', 'move', 'clean', 'hospital', 'visa', 'korean', 'flight'] }]
const ART: Partial<Record<PcKey, string>> = { jobs: 'jobs', room: 'room', used: 'used', shop: 'living' }
const WORDS: [PcKey, PcKey][] = [['kwPart', 'part'], ['kwRoom', 'room'], ['kwDental', 'hospital'], ['kwSim', 'phone']]
const DEPTS: PcKey[] = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']
const FAQ: [PcKey, PcKey][] = [['cVisa', 'q1'], ['cPay', 'q2'], ['cLife', 'q3'], ['hospital', 'q4']]
const COMPARE: { id: PcKey; name: PcKey; p: PcKey; li: PcKey[] }[] = [{ id: 'phone', name: 'phone', p: 'p1', li: ['p1a', 'p1b'] }, { id: 'remit', name: 'remit', p: 'p2', li: ['p2a', 'p2b'] }, { id: 'move', name: 'moveClean', p: 'p3', li: ['p3a', 'p3b'] }, { id: 'visa', name: 'visa', p: 'p4', li: ['p4a', 'p4b'] }]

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
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession(); const pathOf = useListingPath(); const fav = useFavorites(); const rates = useRates(); const [cat, setCat] = useState('')
  const populars = popularsOf(useBlocks()); const def = populars[0]; const all = rankByEligibility(res.data ?? [], viewerOf(me))
  const count = new Map<string, number>(); for (const l of all) { const c = jobCategory(l).id; if (c !== 'other') count.set(c, (count.get(c) ?? 0) + 1) }
  const cats = [...count].sort((a, b) => b[1] - a[1]).slice(0, CATS).map(([c]) => c)
  const list = all.filter((l) => !cat || (cat === 'part' ? isPartTime(l) : jobCategory(l).id === cat)).slice(0, POPULAR); const tx = useJobTitles(list)
  if (!def) return null
  const chip = (id: string, text: string) => <button key={id} type="button" className={`chip${cat === id ? ' on' : ''}`} aria-pressed={cat === id} data-testid="home-cat" onClick={() => setCat(id)}>{text}</button>
  return (
    <section><div className="pc-hh"><h2>{t(def.titleKey as TextKey)}</h2>{all.length > 0 && <Link to={def.moreTo}>{x('allJobs', all.length)} ›</Link>}</div>
      {res.error ? <div className="pc-none" role="alert" data-testid="home-jobs-error">{t('err.unknown')} <button type="button" onClick={res.reload}>{t('err.retry')}</button></div>
        : !res.loading && !all.length ? <div className="pc-none" data-testid="home-jobs-empty">{t('home.noJobs')} <Link to={def.newTo}>{t('home.firstPost')}</Link></div>
          : <>{all.length > 0 && <div className="pc-cats">{chip('', t('common.all'))}{cats.map((c) => chip(c, t(`jobcat.${c}` as TextKey)))}{all.some(isPartTime) && chip('part', x('part'))}</div>}
            <div className="pc-row">{list.map((l) => <JobCard key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} rates={rates} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}</div></>}</section>
  )
}

/** 오른쪽 칸: 병원 찾기 · 많이 묻는 질문 · 광고 자리(대표 확정 시안). 아직 열지 않은 것은 누르면 '준비 중'. */
function Side() {
  const { language } = useI18n(); const x = pcText(language); const hosp = linkOf('hospital')
  return (
    <aside>
      <div className="pc-box"><h2>{x('findHosp')}</h2><div className="pc-sel"><Link to={hosp}>{x('area')}{Icon.chevron({ size: 14 })}</Link><Link to={hosp}>{x('lang')}{Icon.chevron({ size: 14 })}</Link></div>
        <div className="pc-tg">{DEPTS.map((d) => <Link key={d} to={hosp}>{x(d)}</Link>)}</div><Link to={hosp} className="pc-go">{x('findHosp')}</Link></div>
      <div className="pc-box"><h2>{x('faq')}<Link to={linkOf('qna')}>{x('more')} ›</Link></h2>{FAQ.map(([c, k]) => <Link key={k} to={linkOf('qna')} className="pc-q"><i>{x(c)}</i><span>{x(k)}</span></Link>)}</div>
      <Link to={linkOf('ads')} className="pc-ad"><small>{x('ad')}</small><b>{x('adSlot')}</b><span>{x('adWho')}</span></Link>
    </aside>
  )
}

/** PC 메인 — 대표 2026-12-25 확정 시안 '첫화면 B' 그대로. 구역을 빼거나 더하지 않는다(바꾸려면 그림으로 먼저 여쭙는다). */
export default function HomePc() {
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession(); const blocks = useBlocks()
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const kinds = popularsOf(blocks).flatMap((p) => p.kinds); const res = useAsync((r) => r.listings({ kinds }), [kinds.join()]); const n = res.data?.length ?? 0
  const mine = [['/me', 'nav.me'], ['/chat', 'nav.chat'], ['/favorites', 'nav.favorites'], ['/notices', 'nav.notices'], ['/post', 'home.post']] as const
  return (
    <div className="pc"><PcIconDefs />
      <Link to="/jobs" className="pc-strip">{n > 0 && x('strip', n).split(/(\d+개?)/).map((w, i) => (i % 2 ? <b key={i}>{w}</b> : w))}</Link>
      <header className="pc-top"><Link to="/" className="pc-logo">{t('app.name')}</Link>
        <nav className="pc-info">{INFO.map((k) => <Link key={k} to={linkOf(k)}>{x(k)}</Link>)}</nav>
        <div className="pc-top-r"><LangCountry className="pills" /><Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
          {me ? <Link to="/me" className="login-pill">{t('nav.me')}</Link> : <Link to="/auth" className="login-pill" data-testid="home-login">{x('login')}</Link>}</div></header>
      <nav className="pc-nav">{NAV.map((k) => <Link key={k} to={linkOf(k)}>{x(k)}</Link>)}
        <details className="pc-all"><summary aria-label={x('menu')}><i /><i /><i /></summary><div>{mine.map(([to, k]) => <Link key={to} to={to}>{t(k)}</Link>)}</div></details></nav>
      <section className="pc-hero">
        <div><h1>{x('title')}</h1><p>{x('sub')}</p><SearchBox wide />
          <div className="pc-words"><b>{x('hot')}</b>{WORDS.map(([w, to]) => <Link key={w} to={linkOf(to)}>{x(w)}</Link>)}</div></div>
        <div className="pc-photos">{PHOTOS.map((p) => <Link key={p.id} to={linkOf(p.id)} data-testid="home-photo-link" style={{ backgroundImage: `url(${p.img})`, backgroundPosition: p.pos }}><b>{x(p.id)}</b></Link>)}</div>
      </section>
      <div className="pc-groups">{GROUPS.map((g) => <nav key={g.t} style={{ flexGrow: g.ids.length }} aria-label={x(g.t)}><em>{x(g.t)}</em>{g.ids.map((id) => <Link key={id} to={linkOf(id)} data-testid={`menu-${id}`}>{ART[id] ? <span className={`mi mi-${ART[id]}`} /> : <PcIcon id={id} />}{x(id)}</Link>)}</nav>)}</div>
      <div className="pc-cols"><ErrorBoundary><Jobs res={res} /></ErrorBoundary><Side /></div>
      <section className="pc-cmp"><div className="pc-hh"><h2>{x('cmp')}</h2><Link to="/living">{x('allSvc')} ›</Link></div>
        <div>{COMPARE.map((c) => <div key={c.id} className="pc-s4"><h3><PcIcon id={c.id} />{x(c.name)}</h3><p>{x(c.p)}</p><ul>{c.li.map((k) => <li key={k}>{x(k)}</li>)}</ul><Link to={linkOf(c.id)}>{x('cmpBtn')}</Link></div>)}</div></section>
      <footer className="pc-foot"><div><div><b className="pc-logo">{t('app.name')}</b><p>{x('fNote')}</p></div>
        <nav><b>{x('fFind')}</b>{(['jobs', 'room', 'used', 'shop'] as PcKey[]).map((k) => <Link key={k} to={linkOf(k)}>{x(k)}</Link>)}</nav>
        <nav><b>{x('fLife')}</b>{(['phone', 'remit', 'hospital', 'moveClean'] as PcKey[]).map((k) => <Link key={k} to={linkOf(k === 'moveClean' ? 'move' : k)}>{x(k)}</Link>)}</nav>
        <nav><b>{x('fInfo')}</b><Link to={linkOf('qna')}>{x('qna')}</Link><Link to={linkOf('ads')}>{x('ads')}</Link><Link to="/terms">{t('auth.viewTerms')}</Link><Link to="/privacy">{t('auth.viewPrivacy')}</Link></nav></div></footer>
      <nav className="pc-quick"><Link to="/search" aria-label={t('home.search')}>{Icon.search({ size: 21 })}</Link><Link to="/chat" aria-label={t('nav.chat')}>{Icon.chat({ size: 21 })}</Link><Link to="/post" aria-label={t('home.post')}>{Icon.plus({ size: 21 })}</Link><Link to="/favorites" aria-label={t('nav.favorites')}>{Icon.heart({ size: 21 })}</Link></nav>
    </div>
  )
}
