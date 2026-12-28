import type { ReactNode, RefObject } from 'react'
import { Link } from 'react-router-dom'
import type { Listing } from '../data/types'
import { useI18n, type TextKey } from '../i18n'
import { useListingImage } from '../blocks'
import { distanceLabel } from '../geo/geo'
import { ago } from '../ui/ago'
import { Icon } from '../ui/icons'
import { pcText } from '../ui/pcText'
import { whereText } from './roomInfo'
import { krText } from './krTerms'

type Row = Listing & { km: number | null }
interface Props {
  kind: string; title: string; newTo: string; /** 지금 쪽의 글 */ rows: Row[]; count: number; /** 쪽을 넘기면 올라갈 자리 */ top: RefObject<HTMLDivElement>
  q: string; setQ: (s: string) => void; city: string; setCity: (s: string) => void; cities: string[]; /** 종류마다 다른 고르는 칸(방: 거래·방 종류) */ extra: ReactNode
  areas: [string, number][]; total: number; area: string; setArea: (s: string) => void; near: boolean; onNear?: () => void
  /** 카드 글: 가격(없으면 빈 글)·보증금(방)·동 환산·조건 */ priceOf: (l: Listing) => { price: string; deposit: string; vnd: string }; factsOf: (l: Listing) => string[]; titleOf: (title: string) => string; kindName: (k: string) => string
  isFav: (id: string) => boolean; onFav: (id: string) => void; map: ReactNode; status: ReactNode; foot: ReactNode
}

/** PC 방·중고·상점 목록(대표 2026-12-26 시안): 이름·올리기 → 찾기 줄 → 동네·순서 → 사진 카드(방은 오른쪽 지도). 자료·거르기는 ListingBoard가 폰과 같이 만든다. */
export default function LivingBoardPc(p: Props) {
  const { t, language } = useI18n(); const x = pcText(language); const imageOf = useListingImage()
  const one = p.kind === 'room' || p.kind === 'used' || p.kind === 'shop' ? p.kind : ''; const withMap = one === 'room' && p.rows.length > 0
  return (
    <section className={`pj lv${one ? ` lv--${one}` : ''}`}>
      <div className="lv-top"><h1>{one ? x(one) : p.title}<small><b data-testid="listing-count">{p.count} {t('listing.unit')}</b></small></h1>
        <Link to={p.newTo} data-testid="listing-new">＋ {x(one === 'room' ? 'postRoom' : one === 'used' ? 'postUsed' : one === 'shop' ? 'postShop' : 'postAny')}</Link></div>
      <form className="pj-bar" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
        <input data-testid="listing-search" placeholder={x(one === 'room' ? 'roomPh' : one === 'shop' ? 'shopPh' : 'usedPh')} aria-label={t('home.search')} value={p.q} onChange={(e) => p.setQ(e.target.value)} />
        <select value={p.city} aria-label={t('listing.city')} onChange={(e) => p.setCity(e.target.value)}><option value="">{x('allArea')}</option>{p.cities.map((c) => <option key={c} value={c}>{krText(c, language)}</option>)}</select>
        {p.extra}
        <button type="submit">{x('find')}</button>
      </form>
      <div className="pj-t" ref={p.top}><span data-testid="listing-areas">{p.areas.length > 0 && <button type="button" className={p.area ? '' : 'on'} onClick={() => p.setArea('')}>{t('common.all')} {p.total}</button>}
        {p.areas.slice(0, 8).map(([a, n]) => <button key={a} type="button" className={p.area === a ? 'on' : ''} data-testid="listing-area" onClick={() => p.setArea(p.area === a ? '' : a)}>{krText(a, language)} {n}</button>)}</span>
        <span><button type="button" className={p.near ? '' : 'on'} aria-pressed={!p.near} onClick={() => p.near && p.onNear?.()}>{t('listing.latest')}</button>{p.onNear && <button type="button" className={p.near ? 'on' : ''} aria-pressed={p.near} data-testid="listing-nearby" onClick={() => !p.near && p.onNear?.()}>{t('geo.nearby')}</button>}</span></div>
      {p.status}
      <div className={withMap ? 'lv-cols' : undefined}>
        <ul className="lv-list">{p.rows.map((l) => { const { price, deposit, vnd } = p.priceOf(l); const img = imageOf(l); const fav = p.isFav(l.id); const facts = p.factsOf(l)
          const where = [one ? '' : p.kindName(l.kind), whereText(l, language), l.km !== null ? distanceLabel(l.km) : '', ago(l.createdAt, language)].filter(Boolean).join(' · ')
          return <li key={l.id} data-testid="listing"><Link to={`/living/${l.id}`} data-testid="listing-link">
            <i>{img ? <img src={img} alt="" loading="lazy" /> : t('living.noPhoto' as TextKey)}</i>
            {price ? <><b data-testid="listing-price">{price}</b>{deposit && <span data-testid="listing-deposit">{deposit}</span>}{vnd && <small data-testid="listing-vnd">≈ {vnd}</small>}<span>{p.titleOf(l.title)}</span></> : <b>{p.titleOf(l.title)}</b>}
            {facts.length > 0 && <span data-testid="listing-cond">{facts.join(' · ')}</span>}
            <small>{where}</small>
          </Link><button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" onClick={() => p.onFav(l.id)}>{Icon.heart({ size: 18 })}</button></li> })}</ul>
        {withMap && <aside className="pj-m">{p.map}</aside>}
      </div>
      {p.foot}
    </section>
  )
}
