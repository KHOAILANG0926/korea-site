import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { lazyRetry } from '../ui/lazyRetry'
import { Icon } from '../ui/icons'
import Pager from '../ui/Pager'
import { useAsync, useRepo, useSession } from '../data/provider'
import { LISTING_PAGE } from '../data/repo'
import type { Listing } from '../data/types'
import { KR_REGIONS } from './regions'
import { rankByEligibility, viewerOf } from './eligibility'
import { EligTags } from './EligTags'
import { useFavorites } from './useFavorites'
import { useJobTitles } from './useJobTitles'
import { useKindDef, useListingImage } from '../blocks'
import type { ListingKind } from '../data/types'
import { companyOf, isPartTime, jobCategory, workDays, workTime } from './jobInfo'
import { factTags, factsOf, kindName as jobKindName, spotOf, whenText } from './factsView'
import { krText } from './krTerms'
import { ago } from '../ui/ago'
import { useI18n, type TextKey } from '../i18n'
import { errorKey } from '../ui/errorText'
import { RateSource, WageText, useRates } from './WageText'
import { distanceLabel, requestPosition, sortByDistance, type Coord } from '../geo/geo'
import { useIsPc } from '../ui/useIsPc'
import { NO_PICKS, pickJobs, type JobPicks } from './jobFilters'
import { areaCounts, areaGroup, floorText, photoFirst, whereText, hasRoomPrice, roomPay, roomVnd, wonText } from './roomInfo'

const JobBoardPc = lazyRetry(() => import('./JobBoardPc'))
const LivingBoardPc = lazyRetry(() => import('./LivingBoardPc'))
const ListingMap = lazyRetry(() => import('../geo/ListingMap'))

/** 한 쪽에 보이는 글 수(대표 2026-12-27 '하단이 너무 길어지네, 옆으로 이동'): 일자리·방(지도 옆 두 칸) 8, 중고·상점은 사진 칸 2·3·4칸에 맞게 12 */
const PAGE_SIZE = { job: 8, room: 8, photo: 12 }
/** 상세를 보고 뒤로 오면 보던 쪽으로 */
let keptPage = { key: '', n: 1 }

/** 주소의 ?type=part(알바)·full(직장)로 PC 목록을 바로 연다. */
const picksOf = (sp: URLSearchParams): JobPicks => ({ ...NO_PICKS, work: ['part', 'full'].filter((x) => x === sp.get('type')) })

/** 일자리·생활이 같이 쓰는 등록물 목록. 서비스는 종류(kinds)와 주소만 다르다. */
export default function ListingBoard({ kinds, basePath, titleKey, variant }: { kinds: ListingKind[]; basePath: string; titleKey: TextKey; variant?: 'job' }) {
  const { t, language } = useI18n(); const nav = useNavigate(); const [searching, setSearching] = useState(!!new URLSearchParams(window.location.search).get('q')); const fav = useFavorites(); const kindOf = useKindDef(); const kindName = (k: string) => t(kindOf(k)?.labelKey ?? k); const imageOf = useListingImage()
  const [sp, setSp] = useSearchParams(); const k0 = sp.get('kind') as ListingKind | null
  const [kind, setKind] = useState<ListingKind | ''>(k0 && kinds.includes(k0) ? k0 : ''); const [q, setQ] = useState(sp.get('q') ?? ''); const [msg, setMsg] = useState(''); const [here, setHere] = useState<Coord | null>(null); const [city, setCity] = useState(sp.get('city') ?? ''); const [area, setArea] = useState(''); const [af, setAf] = useState<Record<string, string>>(() => Object.fromEntries([...sp].filter(([k]) => !['kind', 'q', 'type'].includes(k))))
  // 검색어·종류·지역은 서버에서 거르고(공고가 많아도 빠짐 없이), 한 쪽(100건)씩 받는다. 마지막 번호의 ›로 다음 쪽을 이어 받는다.
  // 보고 있는 종류 그대로 등록 화면을 연다(중고 → 물건 칸). 종류를 안 골랐으면 등록 고르기 화면으로.
  const newTo = kind ? `/${basePath}/new?kind=${kind}` : kinds.length > 1 ? '/post' : `/${basePath}/new`
  const items = useAsync((r) => r.listings({ kinds: kind ? [kind] : kinds, query: q, city: city || undefined }), [kind, q, city, kinds.join()])
  const repo = useRepo(); const [more, setMore] = useState<{ key: string; page: number; rows: Listing[]; done: boolean }>({ key: '', page: 0, rows: [], done: false })
  const qkey = `${kind}|${q}|${city}|${kinds.join()}`; const extra = more.key === qkey ? more : { key: qkey, page: 0, rows: [], done: false }
  const all = [...(items.data ?? []), ...extra.rows.filter((x) => !(items.data ?? []).some((y) => y.id === x.id))]
  const canMore = !items.loading && !extra.done && (extra.page === 0 ? (items.data?.length ?? 0) >= LISTING_PAGE : true)
  const loadMore = () => { const page = extra.page + 1; repo.listings({ kinds: kind ? [kind] : kinds, query: q, city: city || undefined, page }).then((rows) => setMore({ key: qkey, page, rows: [...extra.rows, ...rows], done: rows.length < LISTING_PAGE }), (e) => setMsg(t(errorKey(e)))) }
  const cities = [...new Set([...KR_REGIONS, ...all.map((l) => l.city).filter(Boolean)])]
  // 숫자 칸(급여 등)은 고르는 칸으로 거르지 않는다. 선택 칸은 화면 글자로 보인다.
  // 거르는 칸: 일자리는 그 종류의 칸, 생활은 고른 종류(방·중고)의 고르는 칸만
  const fields = (kinds.length === 1 ? (kindOf(kinds[0])?.fields ?? []) : (kindOf(kind)?.fields ?? []).filter((f) => f.type === 'select')).filter((f) => f.type !== 'number' && f.key !== 'employ') // 근무 형태는 위 탭(전체/알바)이 거른다
  const optLabel = (f: (typeof fields)[number], o: string) => (f.type === 'select' ? t(`${f.labelKey}.${o}`) : o)
  const rates = useRates()
  const optsOf = (key: string) => [...new Set([...all.map((l) => String(l.attrs[key] ?? '')), af[key] ?? ''].filter(Boolean))] // 주소로 고른 값은 글이 없어도 칸에 보여 풀 수 있게
  const byAttr = all.filter((l) => fields.every((f) => !af[f.key] || String(l.attrs[f.key] ?? '') === af[f.key]))
  const inRegion = city ? byAttr.filter((l) => l.city === city) : byAttr
  // 방(다방 방식, 대표 2026-12-24): 전국 지도에는 방이 있는 곳만 표시하고, 동네를 고르면 그 동네 방만 보이며 지도가 그 동네로 커진다
  const isPc = useIsPc(); const room = variant !== 'job' && kind === 'room'; const areas = room || (isPc && variant !== 'job') ? areaCounts(inRegion) : []; const area1 = areas.some(([a]) => a === area) ? area : ''
  const inCity = area1 ? inRegion.filter((l) => areaGroup(l) === area1) : inRegion
  // 서비스별 칸(비자·기숙사 등)으로 거르는 선택 칸: 등록된 값이 있는 칸만 보인다.
  const attrChips = fields.filter((f) => optsOf(f.key).length > 0).map((f) => (
    <select key={f.key} className={`chip${af[f.key] ? ' on' : ''}`} value={af[f.key] ?? ''} data-testid={`filter-${f.key}`} aria-label={t(f.labelKey as TextKey)} onChange={(e) => setAf({ ...af, [f.key]: e.target.value })}>
      <option value="">{t(f.labelKey as TextKey)}</option>{optsOf(f.key).map((o) => <option key={o} value={o}>{optLabel(f, o)}</option>)}
    </select>
  ))
  // 기본 순서 = 최신순 위에 채용 대상 조건 차등(베트남인 채용 > 내 비자 맞음 > 외국인 가능 > 일반 > 한국 국적 필요). 빼는 공고 없음. '내 주변'을 고르면 거리순이 먼저.
  const { me } = useSession(); const viewer = viewerOf(me)
  const shown = here ? sortByDistance(inCity, here) : (variant === 'job' ? rankByEligibility(inCity, viewer) : photoFirst(inCity)).map((l) => ({ ...l, km: null as number | null }))
  // 일자리 탭(전체 / 알바·시간제): 지도·건수·목록이 같은 줄(list)을 쓴다. 주소 ?type=part로 바로 열 수 있다.
  const [part, setPart] = useState(sp.get('type') === 'part')
  const pc = isPc && variant === 'job'; const [picks, setPicks] = useState<JobPicks>(picksOf(sp)) // PC 왼쪽 고르는 칸
  // PC 머리 줄에서 같은 화면의 다른 메뉴를 누르면(방 → 중고거래, 일자리 다시 누르기) 주소 값으로 다시 맞춘다
  const { key: visit } = useLocation(); const seen = useRef(visit)
  useEffect(() => { if (seen.current === visit) return; seen.current = visit
    if (variant === 'job') { setQ(sp.get('q') ?? ''); setCity(sp.get('city') ?? ''); setPart(sp.get('type') === 'part'); setPicks(picksOf(sp)) } else setKind(k0 && kinds.includes(k0) ? k0 : '')
  }, [visit]) // eslint-disable-line react-hooks/exhaustive-deps
  const parts = variant === 'job' ? shown.filter(isPartTime) : []
  const list = pc ? pickJobs(shown, picks, viewer) : variant === 'job' && part ? parts : shown
  // PC·폰 모두 쪽으로 넘긴다. 찾기·고르기·순서가 바뀌면 첫 쪽부터. 마지막 쪽의 › 는 아직 안 받은 글을 이어 받는다
  const pageKey = `${visit}|${qkey}|${JSON.stringify([picks, af, part, area1])}|${here ? 1 : 0}`; const [at, setAt] = useState(keptPage); const size = PAGE_SIZE[variant ?? (room ? 'room' : 'photo')]; const pages = Math.max(1, Math.ceil(list.length / size)); const page = at.key === pageKey ? Math.min(at.n, pages) : 1
  const pageSeen = useRef(pageKey); useEffect(() => { if (pageSeen.current === pageKey) return; pageSeen.current = pageKey; keptPage = { key: pageKey, n: 1 }; setAt(keptPage) }, [pageKey])
  const goPage = (n: number) => { if (n > pages) loadMore(); keptPage = { key: pageKey, n }; setAt(keptPage) }
  const rows = list.slice((page - 1) * size, page * size); const top = useRef<HTMLDivElement>(null)
  const tx = useJobTitles(list) // 글 제목을 화면 언어로
  const nearby = () => { if (here) { setHere(null); return } requestPosition(navigator.geolocation, (c) => { setMsg(''); setHere(c) }, () => setMsg(t('geo.denied'))) }
  const job = variant === 'job'; const tt = t as (k: string, v?: Record<string, string | number>) => string
  // 종류 칸(보증금·물건 상태 등) 짧게: 이름표의 괄호 설명은 빼고 '보증금 500만원'처럼
  // 종류 칸 짧게: 고르는 칸은 값만(원룸), 숫자 칸은 이름표 괄호의 단위를 붙여(관리비 5만원), 글 칸은 값만. 가격 줄에 이미 나온 칸(거래·보증금·월세)은 뺀다
  const PRICED = ['deal', 'deposit', 'rent']
  const facts = (l: Listing) => (kindOf(l.kind)?.fields ?? []).filter((f) => l.attrs[f.key] && !(hasRoomPrice(l) && PRICED.includes(f.key))).map((f) => { const label = t(f.labelKey as TextKey); const unit = /\(([^)]*)\)/.exec(label)?.[1] ?? ''; const v = String(l.attrs[f.key])
    return l.kind === 'room' && f.key === 'fee' && Number(v) > 0 ? `${label.replace(/\s*\(.*\)/, '')} ${wonText(Number(v), language)}` : floorText(f.key, v, language) ?? (f.type === 'select' ? optLabel(f, v) : f.type === 'number' ? `${f.key === 'size' ? '' : `${label.replace(/\s*\(.*\)/, '')} `}${v}${/^[㎡만]/.test(unit) ? unit : ` ${unit}`}`.trim() : tx(v)) })
  // 생활 카드의 가격(방: 매달 내는 돈 + 보증금)과 동 환산(폰·PC 같이 씀)
  const priceOf = (l: Listing) => { const pay = l.kind === 'room' ? roomPay(l, language) : null; return { price: pay ? pay.main : l.price, deposit: pay?.deposit ?? '', vnd: pay ? roomVnd(l, rates, language) : '' } }
  const mapEl = <React.Suspense fallback={<div className="lb-map" />}><ListingMap items={list.map((l) => ({ ...l, title: job ? tx(l.title) : `${priceOf(l).price} ${tx(l.title)}`.trim(), near: !!l.attrs.near }))} focus={area1 || city} onPick={(id) => nav(`/${basePath}/${id}`)} /></React.Suspense>
  const legend = (job || room) && list.some((l) => l.attrs.near) && <p className="lm-legend" data-testid="map-legend"><span className="spot--exact">● {t((job ? 'fact.exactLegend' : 'living.exactLegend') as TextKey)}</span><span className="spot--near">◎ {t((job ? 'fact.nearLegend' : 'living.nearLegend') as TextKey)}</span></p>
  const map = (cls = '') => (cls ? <div className={cls}>{mapEl}{legend}</div> : mapEl)
  const status = <>
    {msg && <p className="muted">{msg}</p>}
    {items.loading && <p className="muted">{t('common.loading')}</p>}
    {items.error && !items.loading && <p className="muted" role="alert" data-testid="listing-error">{t('err.unknown')} <button type="button" className="chip" onClick={items.reload}>{t('err.retry')}</button></p>}
    {!items.loading && !items.error && list.length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}{!job && <> <Link className="jb-first" to={newTo}>{t('listing.new')}</Link></>}</p>}</>
  const foot = <>
    <Pager page={page} pages={pages} more={canMore} id="list" go={(n) => { goPage(n); top.current?.scrollIntoView({ block: 'start' }) }} />
    {(job || room) && list.length > 0 && rates.length > 0 && <p className="jb-rate"><RateSource /></p>}</>
  const onFav = (id: string) => { fav.toggle(id).catch((e) => setMsg(t(errorKey(e)))) }
  if (pc) return <React.Suspense fallback={<p className="muted">{t('common.loading')}</p>}><JobBoardPc title={t(titleKey)} rows={rows} total={list.length} top={top} base={shown} picks={picks} setPicks={setPicks} viewer={viewer} q={q} setQ={setQ} city={city} setCity={setCity} cities={cities}
    near={!!here} onNear={'geolocation' in navigator ? nearby : undefined} rates={rates} titleOf={tx} isFav={fav.has} onFav={onFav} map={mapEl} legend={legend} extra={attrChips.length > 0 && <div className="chips">{attrChips}</div>} status={status} foot={foot} /></React.Suspense>
  if (isPc) return <React.Suspense fallback={<p className="muted">{t('common.loading')}</p>}><LivingBoardPc kind={kind} title={t(titleKey)} newTo={newTo} rows={rows} count={list.length} top={top} q={q} setQ={setQ} city={city} setCity={setCity} cities={cities} extra={attrChips}
    areas={areas} total={inRegion.length} area={area1} setArea={setArea} near={!!here} onNear={'geolocation' in navigator ? nearby : undefined} priceOf={priceOf} factsOf={facts} titleOf={tx} kindName={kindName} isFav={fav.has} onFav={onFav} map={<>{mapEl}{legend}</>} status={status} foot={foot} /></React.Suspense>
  // 일자리·생활이 같은 모양을 쓴다. 다른 것: 탭(전체·알바 / 종류), 지도(일자리만), 카드 줄 내용
  return (
    <section className={`jb${job ? '' : ' jb--photo'}${room ? ' jb--room' : ''}`}>
      <div className="jb-bar"><h2>{t(titleKey)}</h2>
        <button type="button" className="jb-ic" aria-label={t('home.search')} onClick={() => setSearching((v) => !v)}>{Icon.search({ size: 24 })}</button>
        <Link className="jb-ic" to={newTo} data-testid="listing-new" aria-label={t('listing.new')}>{Icon.plus({ size: 24 })}</Link>
      </div>
      {searching && <input className="lb-search" data-testid="listing-search" autoFocus placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />}
      {!searching && <input className="sr-only" data-testid="listing-search" value={q} onChange={(e) => setQ(e.target.value)} />}
      {job ? <div className="jb-tabs" role="tablist" data-testid="listing-type">
        <button type="button" role="tab" aria-selected={!part} className={part ? '' : 'on'} data-testid="listing-type-all" onClick={() => setPart(false)}>{t('jobd.all')} <small>{shown.length}</small></button>
        <button type="button" role="tab" aria-selected={part} className={part ? 'on' : ''} data-testid="listing-type-part" onClick={() => setPart(true)}>{t('jobd.part')} <small>{parts.length}</small></button>
      </div> : kinds.length > 1 && <div className="jb-tabs" role="tablist" data-testid="listing-kinds">
        {(['', ...kinds] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} data-testid={`listing-kind-${k || 'all'}`} onClick={() => { setKind(k); setSp((o) => { const n = new URLSearchParams(o); if (k) n.set('kind', k); else n.delete('kind'); return n }, { replace: true }) }}>{k ? kindName(k) : t('common.all')}</button>)}
      </div>}
      {job && map()}
      {job && legend}
      <div className="chips" data-testid="listing-chips">
        <select className={`chip${city ? ' on' : ''}`} value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('listing.city')}>
          <option value="">{t('listing.city')}</option>{cities.map((c) => <option key={c} value={c}>{krText(c, language)}</option>)}
        </select>
        {attrChips}
        {'geolocation' in navigator && <button type="button" className={`chip${here ? ' on' : ''}`} data-testid="listing-nearby" onClick={nearby}>{t('geo.nearby')}</button>}
      </div>
      {room && areas.length > 0 && <div className="chips jb-areas" data-testid="listing-areas">
        <button type="button" className={`chip${area1 ? '' : ' on'}`} onClick={() => setArea('')}>{t('living.areaAll' as TextKey)} {inRegion.length}</button>
        {areas.map(([a, n]) => <button key={a} type="button" className={`chip${area1 === a ? ' on' : ''}`} data-testid="listing-area" onClick={() => setArea(area1 === a ? '' : a)}>{krText(a, language)} {n}</button>)}
      </div>}
      <div className="jb-cols">{room && map('jb-side')}<div className="jb-main" ref={top}>
      {!items.loading && !items.error && <div className="jb-count"><b data-testid="listing-count">{list.length} {t('listing.unit')}</b><span>{here ? t('geo.nearby') : t('listing.latest')}</span></div>}
      {status}
      {/* 카드(알바몬 순서): 회사 → 제목 → 채용 대상 → 지역·근무요일·시간 → 급여. 원문에 없는 값은 자리도 만들지 않는다 */}
      <ul className="jb-list">{rows.map((l) => { const f = job ? factsOf(l) : null; const spot = f && spotOf(l, language, tt)
        // 생활 카드(방 = 다방, 중고 = 당근): 사진 → 가격 → 제목 → 조건 → 동네·올린 때
        if (!job) { const { price, deposit, vnd: vndText } = priceOf(l); const where = [whereText(l, language), l.km !== null ? distanceLabel(l.km) : ''].filter(Boolean).join(' · '); return (
        <li key={l.id} className="jb-card jb-pcard" data-testid="listing">
          <button type="button" className="jb-star" aria-label="favorite" onClick={() => onFav(l.id)}>{fav.has(l.id) ? '♥' : '♡'}</button>
          <Link to={`/${basePath}/${l.id}`} className="jb-plink" data-testid="listing-link">
            <div className="jb-pimg">{imageOf(l) ? <img src={imageOf(l)!} alt="" loading="lazy" /> : <span>{t('living.noPhoto' as TextKey)}</span>}</div>
            {price && <b className="jb-price" data-testid="listing-price">{price}</b>}
            {deposit && <span className="jb-pdep" data-testid="listing-deposit">{deposit}</span>}
            {vndText && <small className="jb-vnd" data-testid="listing-vnd">≈ {vndText}</small>}
            <span className="jb-ptitle">{tx(l.title)}</span>
            {facts(l).length > 0 && <span className="jb-pfacts" data-testid="listing-cond">{facts(l).join(' · ')}</span>}
            <small className="jb-pwhere">{[kinds.length > 1 && !kind ? kindName(l.kind) : '', where, ago(l.createdAt, language)].filter(Boolean).join(' · ')}</small>
          </Link>
        </li>) }
        return (
        <li key={l.id} className="jb-card" data-testid="listing">
          <button type="button" className="jb-star" aria-label="favorite" onClick={() => onFav(l.id)}>{fav.has(l.id) ? '★' : '☆'}</button>
          <Link to={`/${basePath}/${l.id}`} className="jb-link" data-testid="listing-link">
            <div className="jb-img">{imageOf(l) ? <img className={l.imageUrl ? undefined : 'cover'} src={imageOf(l)!} alt="" loading="lazy" /> : <span>{f ? jobKindName(f.kind, language) : job ? t(`jobcat.${jobCategory(l).id}` as TextKey) : kindName(l.kind)}</span>}</div>
            <span className="jb-co" data-testid="listing-company">{f ? f.shop || companyOf(l) || t('fact.noShop' as TextKey) : (job && companyOf(l)) || kindName(l.kind)}</span>
            <b className="jb-title">{f ? jobKindName(f.kind, language) : tx(l.title)}</b>
            {spot && <span className={`jb-spot spot--${spot.type}`} data-testid="listing-spot">{spot.type === 'exact' ? '● ' : spot.type === 'near' ? '◎ ' : ''}{spot.text}{l.km !== null ? ` · ${distanceLabel(l.km)}` : ''}</span>}
            {job && isPartTime(l) && <span className="elig"><span className="elig-tag jb-part" data-testid="listing-part">{t('jobd.part')}</span></span>}
            <EligTags l={l} testid="listing-elig" />
            {f ? <><em className="jb-pay"><WageText l={l} rates={rates} fallback={l.price || t('wage.none' as TextKey)} text={l.price} />{f.pay?.tax && <small> · {t('fact.tax' as TextKey)}</small>}</em>
              <span className="jb-when" data-testid="listing-cond">{whenText(f, language, tt)}</span>
              {factTags(f, language, tt).length > 0 && <span className="elig">{factTags(f, language, tt).map((x) => <span className="elig-tag" key={x}>{x}</span>)}</span>}</> : <>
            <span className="jb-loc" data-testid="listing-cond">{[krText(l.city, language), l.km !== null ? distanceLabel(l.km) : '', ...(job ? [krText(workDays(l.desc), language), String(l.attrs.hours ?? '') || workTime(l.desc)] : facts(l))].filter(Boolean).join(' · ')}</span>
            <em className="jb-pay"><WageText l={l} rates={rates} fallback={l.price || (job ? t('wage.none' as TextKey) : '')} text={kindOf(l.kind)?.fields?.some((f) => f.key === 'wage') ? l.price : undefined} /></em></>}
            <small className="jb-ago">{ago(l.createdAt, language)}</small>
          </Link>
        </li>
      ) })}</ul>
      {foot}
      </div></div>
    </section>
  )
}
