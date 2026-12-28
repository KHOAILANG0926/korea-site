import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { popularsOf, useBlocks, useListingImage, useListingPath } from '../../platform/blocks'
import type { Listing } from '../../platform/data/types'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n, type TextKey } from '../../platform/i18n'
import { WageText } from '../../platform/listings/WageText'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import { factsOf, kindName, spotOf } from '../../platform/listings/factsView'
import { krText } from '../../platform/listings/krTerms'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import { Icon } from '../../platform/ui/icons'
import { linkOf } from '../../platform/ui/pcLinks'
import { pcText, type PcKey } from '../../platform/ui/pcText'
import { PcIcon, PcIconDefs } from '../../platform/ui/PcIcons'
import PlazaLife from '../../platform/ui/PlazaLife'
import SearchBox from './SearchBox'

const POPULAR = 6
/** 그림 메뉴 세 묶음. */
const GROUPS: { t: PcKey; ids: PcKey[] }[] = [{ t: 'gWork', ids: ['part', 'full'] }, { t: 'gHome', ids: ['room', 'used', 'shop', 'shopping'] }, { t: 'gLife', ids: ['phone', 'remit', 'move', 'clean', 'hospital', 'visa', 'korean', 'flight'] }]
const ART: Partial<Record<PcKey, string>> = { full: 'jobs', room: 'room', used: 'used', shop: 'living' }
const DEPTS: PcKey[] = ['d1', 'd2', 'd3', 'd4', 'd5']
const DEPT_NO: Partial<Record<PcKey, number>> = { d1: 0, d2: 17, d3: 2, d4: 3, d5: 4 } // 병원 찾기 과 번호(blocks/hospital/text.ts DEPTS)
/** 많이 묻는 질문 중 답이 되는 꿀팁 글이 있는 것은 그 글로 간다(blocks/tips/data.ts id) */
const ANSWER: Partial<Record<PcKey, string>> = { q2: '/tips/unpaid-wage', q3: '/tips/move-address' }
const SERVICES: [PcKey, PcKey][] = [['phone', 'p1'], ['remit', 'p2'], ['move', 'p3'], ['visa', 'p4']]

/** 새 일자리 카드: 하는 일 · 위치 · 급여 세 줄만. 나머지는 상세에서 본다. */
function JobCard({ l, title, to }: { l: Listing; title: string; to: string }) {
  const { t, language } = useI18n(); const tt = t as (k: string, v?: Record<string, string | number>) => string
  const img = useListingImage()(l); const f = factsOf(l); const spot = f && spotOf(l, language, tt)
  const where = spot ? (spot.type === 'none' ? spot.text.split(' · ')[0] : spot.text) : krText(l.city, language)
  return (
    <Link to={to} className="pc-job" data-testid="home-job">
      <i style={img ? { backgroundImage: `url("${img}")` } : undefined}>{!img && Icon.briefcase({ size: 30 })}</i>
      <b>{f ? kindName(f.kind, language) : title}</b><span>{where || '—'}</span>
      <em><WageText l={l} rates={[]} fallback={l.price || t('wage.none' as TextKey)} text={l.price} /></em>
    </Link>
  )
}

/** 일자리: 베트남인 채용이 먼저(목록과 같은 순서). 못 불러오면 '없음'이 아니라 다시 시도를 보인다. */
export function Jobs() {
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession(); const pathOf = useListingPath()
  const populars = popularsOf(useBlocks()); const def = populars[0]; const kinds = populars.flatMap((p) => p.kinds)
  const res = useAsync((r) => r.listings({ kinds }), [kinds.join()]); const list = rankByEligibility(res.data ?? [], viewerOf(me)).slice(0, POPULAR); const tx = useJobTitles(list)
  if (!def) return null
  return (
    <section className="pc-sec"><div className="pc-hh"><h2>{x('newJobs')}</h2><Link to={def.moreTo}>{x('all')} ›</Link></div>
      {res.error ? <div className="pc-none" role="alert" data-testid="home-jobs-error">{t('err.unknown')} <button type="button" onClick={res.reload}>{t('err.retry')}</button></div>
        : !res.loading && !list.length ? <div className="pc-none" data-testid="home-jobs-empty">{t('home.noJobs')} <Link to={def.newTo}>{t('home.firstPost')}</Link></div>
          : <div className="pc-row">{list.map((l) => <JobCard key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} />)}</div>}</section>
  )
}

/** 그림 메뉴 한 칸. 3D 그림이 있는 것은 그 그림(mi-*), 나머지는 PcIcon. */
export function MenuLink({ id }: { id: PcKey }) {
  const x = pcText(useI18n().language)
  return <Link to={linkOf(id)} data-testid={`menu-${id}`}>{ART[id] ? <span className={`mi mi-${ART[id]}`} /> : <PcIcon id={id} />}{x(id === 'shopping' ? 'shoppingS' : id)}</Link>
}
export function HospitalAsk({ icon }: { icon?: boolean }) {
  const x = pcText(useI18n().language)
  return <section className="pc-band">{icon && <PcIcon id="hospital" />}<small>{x('hospAsk')}</small><h2>{x('hospTitle')}</h2><div>{DEPTS.map((d) => <Link key={d} to={`${linkOf('hospital')}?dept=${DEPT_NO[d]}`}>{x(d)}</Link>)}</div><Link to={linkOf('hospital')} className="pc-go">{x('findHosp')}</Link></section>
}
export function Services() {
  const x = pcText(useI18n().language)
  return <section className="pc-sec"><div className="pc-hh"><h2>{x('cmp')}</h2></div>
    <div className="pc-svc">{SERVICES.map(([id, p]) => <Link key={id} to={linkOf(id)}><PcIcon id={id} /><b>{x(id)}</b><span>{x(p)}</span></Link>)}</div></section>
}
export function Faq({ children }: { children?: ReactNode }) {
  const x = pcText(useI18n().language)
  return <section className="pc-sec"><div className="pc-hh"><h2>{x('faq')}</h2><Link to={linkOf('qna')}>{x('all')} ›</Link></div>
    <div className="pc-qa">{(['q1', 'q2', 'q3', 'q4'] as PcKey[]).map((k) => <Link key={k} to={ANSWER[k] ?? linkOf('qna')}>{x(k)}{Icon.chevron({ size: 16 })}</Link>)}</div>{children}</section>
}

/** PC 메인 — 대표 2026-12-25 시안 '메인정리'(아정당 기준: 글은 적고 가볍게, 여백은 넓게). 맨 위 그림은 광장 입구(대표 2026-12-26, 사진 세 칸 대신). 구역을 빼거나 더하지 않는다(바꾸려면 그림으로 먼저 여쭙는다). 머리 줄·바닥글·바로가기는 모든 PC 화면 공통(platform/ui/PcChrome). */
export default function HomePc() {
  const { t, language } = useI18n(); const x = pcText(language)
  return (
    <div className="pc"><PcIconDefs />
      <section className="pc-hero">
        <div><h1>{x('title')}</h1><p>{x('sub')}</p><SearchBox wide /></div>
        <Link to="/plaza" className="pc-plaza" data-testid="home-plaza"><PlazaLife /><b>{t('nav.plaza')}</b></Link>
      </section>
      <div className="pc-groups">{GROUPS.map((g) => <nav key={g.t} style={{ flexGrow: g.ids.length }} aria-label={x(g.t)}><em>{x(g.t)}</em>{g.ids.map((id) => <MenuLink key={id} id={id} />)}</nav>)}</div>
      <ErrorBoundary><Jobs /></ErrorBoundary>
      <HospitalAsk />
      <Services />
      <Faq><Link to={linkOf('ads')} className="pc-ad">{x('ad')}</Link></Faq>
    </div>
  )
}
