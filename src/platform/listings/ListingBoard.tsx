import React, { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { lazyRetry } from '../ui/lazyRetry'
import { Icon } from '../ui/icons'
import { useAsync, useRepo, useSession } from '../data/provider'
import { LISTING_PAGE } from '../data/repo'
import type { Listing } from '../data/types'
import { KR_REGIONS } from './regions'
import { rankByEligibility, viewerOf } from './eligibility'
import { EligTags } from './EligTags'
import { useFavorites } from './useFavorites'
import { companyOf, isPartTime, workDays, workTime } from './jobInfo'
import { JobPhotoView } from './JobPhotoView'
import { useListTexts } from './useListTexts'
import { useKindDef } from '../blocks'
import type { ListingKind } from '../data/types'
import { useI18n, type TextKey } from '../i18n'
import { errorKey } from '../ui/errorText'
import { WageText, useRates, RateSource } from './WageText'
import { distanceLabel, requestPosition, sortByDistance, type Coord } from '../geo/geo'

const ListingMap = lazyRetry(() => import('../geo/ListingMap'))
const ago = (ms: number, lang: string) => { const m = Math.max(1, Math.round((Date.now() - ms) / 60000)); const f = new Intl.RelativeTimeFormat(lang, { numeric: 'always', style: 'narrow' }); return m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day') }

/** 일자리·생활이 같이 쓰는 등록물 목록. 서비스는 종류(kinds)와 주소만 다르다. */
export default function ListingBoard({ kinds, basePath, titleKey, variant }: { kinds: ListingKind[]; basePath: string; titleKey: TextKey; variant?: 'job' }) {
  const { t, language } = useI18n(); const nav = useNavigate(); const [searching, setSearching] = useState(!!new URLSearchParams(window.location.search).get('q')); const fav = useFavorites(); const kindOf = useKindDef(); const kindName = (k: string) => t(kindOf(k)?.labelKey ?? k)
  const [sp] = useSearchParams(); const k0 = sp.get('kind') as ListingKind | null
  const [kind, setKind] = useState<ListingKind | ''>(k0 && kinds.includes(k0) ? k0 : ''); const [q, setQ] = useState(sp.get('q') ?? ''); const [msg, setMsg] = useState(''); const [here, setHere] = useState<Coord | null>(null); const [city, setCity] = useState(''); const [af, setAf] = useState<Record<string, string>>({})
  // 검색어·종류·지역은 서버에서 거르고(공고가 많아도 빠짐 없이), 한 쪽(100건)씩 받는다. '더보기'로 다음 쪽을 붙인다.
  const items = useAsync((r) => r.listings({ kinds: kind ? [kind] : kinds, query: q, city: city || undefined }), [kind, q, city, kinds.join()])
  const repo = useRepo(); const [more, setMore] = useState<{ key: string; page: number; rows: Listing[]; done: boolean }>({ key: '', page: 0, rows: [], done: false })
  const qkey = `${kind}|${q}|${city}|${kinds.join()}`; const extra = more.key === qkey ? more : { key: qkey, page: 0, rows: [], done: false }
  const all = [...(items.data ?? []), ...extra.rows.filter((x) => !(items.data ?? []).some((y) => y.id === x.id))]
  const canMore = !items.loading && !extra.done && (extra.page === 0 ? (items.data?.length ?? 0) >= LISTING_PAGE : true)
  const loadMore = () => { const page = extra.page + 1; repo.listings({ kinds: kind ? [kind] : kinds, query: q, city: city || undefined, page }).then((rows) => setMore({ key: qkey, page, rows: [...extra.rows, ...rows], done: rows.length < LISTING_PAGE }), (e) => setMsg(t(errorKey(e)))) }
  const cities = [...new Set([...KR_REGIONS, ...all.map((l) => l.city).filter(Boolean)])]
  // 숫자 칸(급여 등)은 고르는 칸으로 거르지 않는다. 선택 칸은 화면 글자로 보인다.
  const fields = (kinds.length === 1 ? (kindOf(kinds[0])?.fields ?? []) : []).filter((f) => f.type !== 'number')
  const optLabel = (f: (typeof fields)[number], o: string) => (f.type === 'select' ? t(`${f.labelKey}.${o}`) : o)
  const rates = useRates()
  const optsOf = (key: string) => [...new Set(all.map((l) => String(l.attrs[key] ?? '')).filter(Boolean))]
  const byAttr = all.filter((l) => fields.every((f) => !af[f.key] || String(l.attrs[f.key] ?? '') === af[f.key]))
  const inCity = city ? byAttr.filter((l) => l.city === city) : byAttr
  // 서비스별 칸(비자·기숙사 등)으로 거르는 선택 칸: 등록된 값이 있는 칸만 보인다.
  const attrChips = fields.filter((f) => optsOf(f.key).length > 0).map((f) => (
    <select key={f.key} className={`chip${af[f.key] ? ' on' : ''}`} value={af[f.key] ?? ''} data-testid={`filter-${f.key}`} aria-label={t(f.labelKey as TextKey)} onChange={(e) => setAf({ ...af, [f.key]: e.target.value })}>
      <option value="">{t(f.labelKey as TextKey)}</option>{optsOf(f.key).map((o) => <option key={o} value={o}>{optLabel(f, o)}</option>)}
    </select>
  ))
  // 기본 순서 = 최신순 위에 채용 대상 조건 차등(베트남인 채용 > 내 비자 맞음 > 외국인 가능 > 일반 > 한국 국적 필요). 빼는 공고 없음. '내 주변'을 고르면 거리순이 먼저.
  const { me } = useSession(); const viewer = viewerOf(me)
  const shown = here ? sortByDistance(inCity, here) : rankByEligibility(inCity, viewer).map((l) => ({ ...l, km: null as number | null }))
  // 일자리: 전체 / 알바(시간제) 구분. 알바 카드는 시급·근무시간·요일을 먼저 보인다.
  const [mode, setMode] = useState<'all' | 'part'>(sp.get('type') === 'part' ? 'part' : 'all'); const [showMap, setShowMap] = useState(sp.get('map') === '1'); const mapOpened = useRef(false)
  const partN = variant === 'job' ? shown.filter(isPartTime).length : 0
  const list = variant === 'job' && mode === 'part' ? shown.filter(isPartTime) : shown
  const tx = useListTexts(variant === 'job' ? list : [], language) // 목록 글(제목·지역·근무요일)을 내 언어로 — 한국어 화면은 원문
  const nearby = () => { if (here) { setHere(null); return } requestPosition(navigator.geolocation, (c) => { setMsg(''); setHere(c) }, () => setMsg(t('geo.denied'))) }
  if (variant === 'job') return (
    <section className="jb">
      <div className="jb-bar"><h2>{t(titleKey)}</h2>
        <button type="button" className="jb-ic" aria-label={t('home.search')} onClick={() => setSearching((v) => !v)}>{Icon.search({ size: 24 })}</button>
        <Link className="jb-ic" to={`/${basePath}/new`} data-testid="listing-new" aria-label={t('listing.new')}>{Icon.plus({ size: 24 })}</Link>
      </div>
      {searching && <input className="lb-search" data-testid="listing-search" autoFocus placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />}
      {!searching && <input className="sr-only" data-testid="listing-search" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="jb-tabs" role="tablist" data-testid="listing-type">
        <button type="button" role="tab" aria-selected={mode === 'all'} className={mode === 'all' ? 'on' : ''} data-testid="listing-type-all" onClick={() => setMode('all')}>{t('jobd.all')} <small>{shown.length}</small></button>
        <button type="button" role="tab" aria-selected={mode === 'part'} className={mode === 'part' ? 'on' : ''} data-testid="listing-type-part" onClick={() => setMode('part')}>{t('jobd.part')} <small>{partN}</small></button>
      </div>
      <div className="chips" data-testid="listing-chips">
        <span className="chip chip-ic" aria-hidden="true">⚙</span>
        <select className={`chip${city ? ' on' : ''}`} value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('listing.city')}>
          <option value="">{t('listing.city')}</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {attrChips}
        {'geolocation' in navigator && <button type="button" className={`chip${here ? ' on' : ''}`} data-testid="listing-nearby" onClick={nearby}>📍 {t('geo.nearby')}</button>}
        <button type="button" className={`chip${showMap ? ' on' : ''}`} data-testid="listing-map-toggle" aria-pressed={showMap} onClick={() => { mapOpened.current = !showMap; setShowMap((v) => !v) }}>🗺 {t('jobd.map' as TextKey)}</button>
      </div>
      {/* 지도는 '지도' 단추 바로 아래에 열고 그 자리로 화면을 맞춘다(위에 열면 화면 밖에 생겨 반응이 없어 보임) */}
      {showMap && <div ref={(e) => { if (e && mapOpened.current) { mapOpened.current = false; e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) } }} data-testid="listing-map-open"><React.Suspense fallback={<div className="lb-map" />}><ListingMap items={list} onPick={(id) => nav(`/${basePath}/${id}`)} /></React.Suspense></div>}
      <div className="jb-count"><b data-testid="listing-count">{list.length} {t('listing.unit')}</b><span>{here ? t('geo.nearby') : t('listing.latest')} ▾</span></div>
      {msg && <p className="muted">{msg}</p>}
      {items.loading && <p className="muted">{t('common.loading')}</p>}
      {!items.loading && list.length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}</p>}
      {/* A안(대표 2026-12-17, 알바몬 목록 기준): 1열 행 — 왼쪽 작은 대표 사진, 회사·시각·별 / 제목 / 근무시간·요일 / 지역·급여 + 지원하기 */}
      <ul className="jb-list">{list.map((l) => { const part = isPartTime(l); const time = workTime(l.desc); const wd = workDays(l.desc); return (
        <li key={l.id} className={`jb-card${part ? ' jb-card--part' : ''}`} data-testid="listing">
          <Link to={`/${basePath}/${l.id}`} className="jb-link" data-testid="listing-link">
            {/* 대표 사진: 사업장 사진 → 직무 참고 이미지(장면별, 공고마다 고정) → 사진 준비 중 자리 */}
            <div className="jb-img"><JobPhotoView l={l} testid="listing-photo" /></div>
            <span className="jb-co">{companyOf(l) || kindName(l.kind)} · <time>{ago(l.createdAt, language)}</time></span>
            <b className="jb-title">{part && <span className="jb-part" data-testid="listing-part">{t('jobd.part')}</span>}{tx(l.title)}</b>
            <EligTags l={l} testid="listing-elig" />
            {(time || wd) && <span className="jb-time" data-testid="listing-time">{[time, wd && tx(wd)].filter(Boolean).join(' · ')}</span>}
            <span className="jb-meta"><span className="jb-loc">{[l.city && tx(l.city), l.km !== null ? distanceLabel(l.km) : ''].filter(Boolean).join(' · ')}</span>
              <em className="jb-pay"><WageText l={l} rates={rates} fallback={l.price} text={kindOf(l.kind)?.fields?.some((f) => f.key === 'wage') ? l.price : undefined} /></em></span>
          </Link>
          <button type="button" className="jb-star" aria-label="favorite" onClick={() => { fav.toggle(l.id).catch((e) => setMsg(t(errorKey(e)))) }}>{fav.has(l.id) ? '★' : '☆'}</button>
          {/* 수집 공고는 운영자 계정 이름으로 등록되므로 '내 공고' 숨김은 직접 올린 공고에만 */}
          {(me?.id !== l.ownerId || 'source' in l.attrs) && <Link className="jb-apply" to={`/${basePath}/${l.id}?apply=1`} data-testid="listing-apply">{t('jobd.apply' as TextKey)}</Link>}
        </li>
      ) })}</ul>
      {rates.length > 0 && <p className="jb-rate-src">{t('wage.rateSrc' as TextKey)}: <RateSource /></p>}
      {canMore && <p><button type="button" className="btn btn--ghost" data-testid="listing-more" onClick={loadMore}>{t('home.more')}</button></p>}
    </section>
  )
  return (
    <section>
      <div className="lb-head"><h2>{t(titleKey)}</h2><Link className="btn" to={`/${basePath}/new`} data-testid="listing-new">＋ {t('listing.new')}</Link></div>
      <input className="lb-search" data-testid="listing-search" placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips" data-testid="listing-chips">
        {kinds.length > 1 && <>
          <button type="button" className={`chip${kind === '' ? ' on' : ''}`} onClick={() => setKind('')}>{t('common.all')}</button>
          {kinds.map((k) => <button key={k} type="button" className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>{kindName(k)}</button>)}
        </>}
        <select className={`chip${city ? ' on' : ''}`} value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('listing.city')}>
          <option value="">{t('listing.city')}</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {'geolocation' in navigator && <button type="button" className={`chip${here ? ' on' : ''}`} data-testid="listing-nearby" onClick={nearby}>📍 {t('geo.nearby')}</button>}
      </div>
      {!items.loading && <p className="lb-count" data-testid="listing-count">{shown.length} {t('listing.unit')}</p>}
      {msg && <p className="muted">{msg}</p>}
      {items.loading && <p className="muted">{t('common.loading')}</p>}
      {!items.loading && shown.length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}</p>}
      <ul className="cards">{shown.map((l) => (
        <li key={l.id} className="card lcard" data-testid="listing">
          {l.imageUrl && <img className="thumb" src={l.imageUrl} alt="" />}
          <Link className="lt" to={`/${basePath}/${l.id}`} data-testid="listing-link"><b>{l.title}</b></Link>
          <EligTags l={l} testid="listing-elig" />
          <small className="lm">{[kindName(l.kind), l.city, l.km !== null ? distanceLabel(l.km) : ''].filter(Boolean).join(' · ')}</small>
          {l.desc && <p className="muted">{l.desc.slice(0, 120)}</p>}
          <p className="lp">{l.price}</p>
          <button type="button" className="lfav" aria-label="favorite" onClick={() => { fav.toggle(l.id).catch((e) => setMsg(t(errorKey(e)))) }}>{fav.has(l.id) ? '♥' : '♡'}</button>
        </li>
      ))}</ul>
      {canMore && <p><button type="button" className="btn btn--ghost" data-testid="listing-more" onClick={loadMore}>{t('home.more')}</button></p>}
    </section>
  )
}
