import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Listing } from '../data/types'
import { useI18n, type TextKey } from '../i18n'
import { useListingImage } from '../blocks'
import { distanceLabel } from '../geo/geo'
import { ago } from '../ui/ago'
import { Icon } from '../ui/icons'
import Pager from '../ui/Pager'
import { pcText, type PcKey } from '../ui/pcText'
import { EligTags } from './EligTags'
import { WageText, type useRates } from './WageText'
import type { Viewer } from './eligibility'
import { factTags, factsOf, kindName, spotOf, whenText } from './factsView'
import { companyOf, isPartTime, jobCategory, workDays, workTime } from './jobInfo'
import { FIT, hasPick, KOREAN, togglePick, WORK, type JobPicks } from './jobFilters'
import { krText } from './krTerms'

type Row = Listing & { km: number | null }
interface Props {
  title: string; /** 지금 쪽의 공고 */ rows: Row[]; total: number; page: number; pages: number; more: boolean; goPage: (n: number) => void; /** 고르는 칸의 개수를 세는 공고(지역·검색어까지만 거른 것) */ base: Listing[]; picks: JobPicks; setPicks: (p: JobPicks) => void; viewer: Viewer
  q: string; setQ: (s: string) => void; city: string; setCity: (s: string) => void; cities: string[]; near: boolean; onNear?: () => void
  rates: ReturnType<typeof useRates>; titleOf: (s: string) => string; isFav: (id: string) => boolean; onFav: (id: string) => void
  map: ReactNode; legend: ReactNode; extra: ReactNode; status: ReactNode; foot: ReactNode
}

/** PC 일자리 목록(대표 2026-12-25 시안 '일자리목록_PC'): 찾기 줄 → 왼쪽 고르는 칸 · 가운데 목록 · 오른쪽 지도. 자료·거르기는 ListingBoard가 폰과 같이 만든다. */
export default function JobBoardPc(p: Props) {
  const { t, language } = useI18n(); const x = pcText(language); const tt = t as (k: string, v?: Record<string, string | number>) => string; const imageOf = useListingImage(); const top = useRef<HTMLDivElement>(null)
  const count = (g: keyof JobPicks, id: string) => p.base.filter((l) => hasPick(l, g, id, p.viewer)).length
  const cats = [...new Set(p.base.map((l) => jobCategory(l).id))].filter((c) => c !== 'other').sort((a, b) => count('cat', b) - count('cat', a))
  const parts = count('work', 'part'); const only = (id: string) => p.picks.work.length === 1 && p.picks.work[0] === id; const onlyPart = only('part')
  const group = (title: PcKey, g: keyof JobPicks, ids: readonly string[], label: (id: string) => string) => (
    <fieldset><legend>{x(title)}</legend>{ids.map((id) => { const n = count(g, id); const on = p.picks[g].includes(id); const ask = g === 'fit' && id === 'visa' && !p.viewer.visas.length
      return ask ? <Link key={id} to="/me" className="pj-ask"><span>{label(id)}</span><small>{x('visaAsk')}</small></Link>
        : <label key={id} className={n || on ? '' : 'none'}><input type="checkbox" checked={on} disabled={!n && !on} data-testid={`pick-${g}-${id}`} onChange={() => p.setPicks(togglePick(p.picks, g, id))} /><span>{label(id)}</span><small>{n}</small></label> })}</fieldset>
  )
  const tab = (on: boolean, text: string, n: number, id: string, work: string[]) => <button type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} data-testid={`listing-type-${id}`} onClick={() => p.setPicks({ ...p.picks, work })}>{text} {n}</button>
  return (
    <section className="pj">
      <h1>{p.title}<small><b data-testid="listing-count">{p.total} {t('listing.unit')}</b></small></h1>
      <form className="pj-bar" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <input data-testid="listing-search" placeholder={x('jobPh')} aria-label={t('home.search')} value={p.q} onChange={(e) => p.setQ(e.target.value)} />
        <select value={p.city} aria-label={t('listing.city')} onChange={(e) => p.setCity(e.target.value)}><option value="">{x('allArea')}</option>{p.cities.map((c) => <option key={c} value={c}>{krText(c, language)}</option>)}</select>
        <select value={p.picks.cat.length === 1 ? p.picks.cat[0] : ''} aria-label={x('fCat')} data-testid="pick-cat" onChange={(e) => p.setPicks({ ...p.picks, cat: e.target.value ? [e.target.value] : [] })}><option value="">{x('fCat')}</option>{cats.map((c) => <option key={c} value={c}>{t(`jobcat.${c}` as TextKey)}</option>)}</select>
        <button type="submit">{x('find')}</button>
      </form>
      <div className="pj-g">
        <div className="pj-f">
          {group('fFit', 'fit', FIT, (id) => (id === 'visa' ? x('myVisa') : t(`elig.${id}` as TextKey)))}
          {group('fWork', 'work', WORK, (id) => (id === 'part' ? t('jobd.part' as TextKey) : x('full')))}
          {cats.length > 0 && group('fCat', 'cat', cats, (id) => t(`jobcat.${id}` as TextKey))}
          {group('korean', 'korean', KOREAN, (id) => x(`ko_${id}` as PcKey))}
          {p.extra}
        </div>
        <div className="pj-l" ref={top}>
          <div className="pj-t"><span role="tablist" data-testid="listing-type">{tab(!p.picks.work.length, t('common.all'), p.base.length, 'all', [])}{tab(onlyPart, t('jobd.part' as TextKey), parts, 'part', ['part'])}{tab(only('full'), x('full'), p.base.length - parts, 'full', ['full'])}</span>
            <span><button type="button" className={p.near ? '' : 'on'} aria-pressed={!p.near} onClick={() => p.near && p.onNear?.()}>{t('listing.latest')}</button>{p.onNear && <button type="button" className={p.near ? 'on' : ''} aria-pressed={p.near} data-testid="listing-nearby" onClick={() => !p.near && p.onNear?.()}>{t('geo.nearby')}</button>}</span></div>
          {p.status}
          <ul className="jb-list">{p.rows.map((l) => { const f = factsOf(l); const spot = f && spotOf(l, language, tt); const img = imageOf(l); const fav = p.isFav(l.id)
            const where = spot ? spot.text : krText(l.city, language); const when = f ? whenText(f, language, tt) : [krText(workDays(l.desc), language), String(l.attrs.hours ?? '') || workTime(l.desc)].filter(Boolean).join(' · ')
            return <li key={l.id} data-testid="listing"><Link to={`/jobs/${l.id}`} data-testid="listing-link">
              <i className={l.imageUrl ? 'own' : ''} style={img ? { backgroundImage: `url("${img}")` } : undefined}>{!img && Icon.briefcase({ size: 28 })}</i>
              <div><b>{f ? kindName(f.kind, language) : p.titleOf(l.title)}</b><p data-testid="listing-company">{f?.shop || companyOf(l) || t('fact.noShop' as TextKey)}</p>
                <p><span className={spot ? `spot--${spot.type}` : ''} data-testid="listing-spot">{spot?.type === 'exact' ? '● ' : spot?.type === 'near' ? '◎ ' : ''}{where}{l.km !== null ? ` · ${distanceLabel(l.km)}` : ''}</span>{when && <span data-testid="listing-cond"> · {when}</span>}</p>
                <div className="pj-tags"><EligTags l={l} testid="listing-elig" />{isPartTime(l) && <span className="elig-tag jb-part" data-testid="listing-part">{t('jobd.part' as TextKey)}</span>}{f && factTags(f, language, tt).map((s) => <span className="elig-tag jb-part" key={s}>{s}</span>)}</div></div>
              <div className="pj-p"><em><WageText l={l} rates={p.rates} fallback={l.price || t('wage.none' as TextKey)} text={l.price} />{f?.pay?.tax && <small> · {t('fact.tax' as TextKey)}</small>}</em><small>{ago(l.createdAt, language)}</small><u>{x('detail')}</u></div>
            </Link><button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" onClick={() => p.onFav(l.id)}>{Icon.heart({ size: 18 })}</button></li> })}</ul>
          <Pager page={p.page} pages={p.pages} more={p.more} id="job" go={(n) => { p.goPage(n); top.current?.scrollIntoView({ block: 'start' }) }} />
          {p.foot}
        </div>
        <aside className="pj-m">{p.map}{p.legend}</aside>
      </div>
    </section>
  )
}
