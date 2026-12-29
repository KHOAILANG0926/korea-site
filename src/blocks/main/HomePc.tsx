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
import { photosOf, roomPay, whereText } from '../../platform/listings/roomInfo'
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

/** 새 숙소 두 줄(대표 2026-12-29 "일자리 밑에 숙소 2줄"): 사진이 있는 방만 최근 순 6곳. 사진 · 제목 · 동네 · 매달 내는 돈(목록과 같은 roomPay). 방이 없으면 구역을 보이지 않는다. */
const ROOMS = 6
export function Rooms() {
  const { language } = useI18n(); const x = pcText(language); const pathOf = useListingPath()
  const res = useAsync((r) => r.listings({ kinds: ['room'] }), []); const list = (res.data ?? []).filter((l) => photosOf(l).length > 0).slice(0, ROOMS)
  if (!list.length) return null
  return (
    <section className="pc-sec" data-testid="home-rooms"><div className="pc-hh"><h2>{x('newRooms')}</h2><Link to={linkOf('room')}>{x('all')} ›</Link></div>
      <div className="pc-row">{list.map((l) => { const pay = roomPay(l, language); return (
        <Link key={l.id} to={pathOf(l)} className="pc-job" data-testid="home-room">
          <i style={{ backgroundImage: `url("${photosOf(l)[0]}")` }} /><b>{l.title}</b><span>{whereText(l, language) || '—'}</span>
          <em>{pay.main}{pay.deposit && <small> · {pay.deposit}</small>}</em>
        </Link>) })}</div></section>
  )
}

/** 한국 생활 그림(대표 2026-12-29 "병원 빼고 이거 넣자" — 참고: 계단 위에 서비스가 놓인 큰 그림). 계단은 직접 그린 그림, 물건은 그림 메뉴와 같은 3D 그림, 이름표는 그 화면으로 간다. */
const STEPS: { id: PcKey; art: string; x: number; y: number }[] = [{ id: 'full', art: 'jobs', x: 17, y: 54 }, { id: 'room', art: 'room', x: 39, y: 37 }, { id: 'used', art: 'used', x: 60, y: 21 }, { id: 'shop', art: 'living', x: 79, y: 5 }]
const TIERS: [number, number, number, number][] = [[690, 96, 340, 84], [500, 170, 520, 88], [290, 246, 620, 90], [70, 324, 680, 92]]
export function LifeSteps() {
  const x = pcText(useI18n().language)
  return (
    <section className="pc-sec" data-testid="home-steps"><div className="pc-hh pc-hh--col"><h2>{x('stepsTitle')}</h2><p>{x('stepsSub')}</p></div>
      <div className="pc-steps">
        <svg viewBox="0 0 1100 460" aria-hidden="true">
          {[[150, 150, 1], [330, 70, .8], [600, 60, .9]].map(([cx, cy, k]) => <g key={cx} fill="#fff" transform={`translate(${cx} ${cy}) scale(${k})`}><circle r="22" /><circle cx="26" cy="6" r="17" /><circle cx="-24" cy="8" r="15" /><rect x="-38" y="6" width="80" height="18" rx="9" /></g>)}
          {TIERS.map(([tx, ty, w, h]) => <g key={ty}><rect x={tx} y={ty + 30} width={w} height={h} rx={h / 2} fill="#e3c9ab" /><rect x={tx} y={ty} width={w} height={h} rx={h / 2} fill="#f7e8d6" /><rect x={tx + 26} y={ty + h / 2 - 1} width={w - 52} height="2" rx="1" fill="none" stroke="#ecd7bd" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" /></g>)}
          {[[120, 372], [640, 384], [360, 296], [840, 300], [560, 214], [960, 222], [740, 136], [990, 142]].map(([bx, by]) => <g key={`${bx}-${by}`} transform={`translate(${bx} ${by})`}><ellipse cy="9" rx="22" ry="7" fill="#c9b08e" opacity=".55" /><circle cx="-9" cy="0" r="10" fill="#8fae4e" /><circle cx="8" cy="-1" r="11" fill="#9dbb58" /><circle cx="0" cy="-10" r="10" fill="#a9c765" /></g>)}
        </svg>
        {STEPS.map((s) => <Link key={s.id} to={linkOf(s.id)} style={{ left: `${s.x}%`, top: `${s.y}%` }} data-testid={`step-${s.id}`}><b>{x(s.id === 'full' ? 'jobs' : s.id)}</b><i className={`mi-${s.art}`} /></Link>)}
      </div></section>
  )
}

/** 그림 메뉴 한 칸. 3D 그림이 있는 것은 그 그림(mi-*), 나머지는 PcIcon. */
export function MenuLink({ id }: { id: PcKey }) {
  const x = pcText(useI18n().language)
  return <Link to={linkOf(id)} data-testid={`menu-${id}`}>{ART[id] ? <span className={`mi mi-${ART[id]}`} /> : <PcIcon id={id} />}{x(id === 'shopping' ? 'shoppingS' : id)}</Link>
}
export function HospitalAsk() {
  const x = pcText(useI18n().language)
  return <section className="pc-band"><small>{x('hospAsk')}</small><h2>{x('hospTitle')}</h2><div>{DEPTS.map((d) => <Link key={d} to={`${linkOf('hospital')}?dept=${DEPT_NO[d]}`}>{x(d)}</Link>)}</div><Link to={linkOf('hospital')} className="pc-go">{x('findHosp')}</Link></section>
}
export function Faq({ children }: { children?: ReactNode }) {
  const x = pcText(useI18n().language)
  return <section className="pc-sec"><div className="pc-hh"><h2>{x('faq')}</h2><Link to={linkOf('qna')}>{x('all')} ›</Link></div>
    <div className="pc-qa">{(['q1', 'q2', 'q3', 'q4'] as PcKey[]).map((k) => <Link key={k} to={ANSWER[k] ?? linkOf('qna')}>{x(k)}{Icon.chevron({ size: 16 })}</Link>)}</div>{children}</section>
}

/** PC 메인 — 대표 2026-12-25 시안 '메인정리'(아정당 기준: 글은 적고 가볍게, 여백은 넓게). 맨 위 그림은 광장 입구(대표 2026-12-26, 사진 세 칸 대신). 아래 '생활 서비스' 네 칸은 위 그림 메뉴와 겹쳐 뺌(대표 2026-12-29). 새 일자리 밑에 새 숙소 두 줄, 병원 띠 대신 한국 생활 그림(대표 2026-12-29 — 병원 띠는 폰 메인에만 남음). 구역을 빼거나 더하지 않는다(바꾸려면 그림으로 먼저 여쭙는다). 머리 줄·바닥글·바로가기는 모든 PC 화면 공통(platform/ui/PcChrome). */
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
      <ErrorBoundary><Rooms /></ErrorBoundary>
      <LifeSteps />
      <Faq><Link to={linkOf('ads')} className="pc-ad">{x('ad')}</Link></Faq>
    </div>
  )
}
