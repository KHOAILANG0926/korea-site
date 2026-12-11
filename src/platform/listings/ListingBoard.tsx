import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAsync } from '../data/provider'
import { useFavorites } from './useFavorites'
import { useKindDef } from '../blocks'
import type { ListingKind } from '../data/types'
import { useI18n, type TextKey } from '../i18n'
import { errorKey } from '../ui/errorText'
import { distanceLabel, sortByDistance, type Coord } from '../geo/geo'

/** 일자리·생활이 같이 쓰는 등록물 목록. 서비스는 종류(kinds)와 주소만 다르다. */
export default function ListingBoard({ kinds, basePath, titleKey }: { kinds: ListingKind[]; basePath: string; titleKey: TextKey; noteKey?: TextKey }) {
  const { t } = useI18n(); const fav = useFavorites(); const kindOf = useKindDef(); const kindName = (k: string) => t(kindOf(k)?.labelKey ?? k)
  const [sp] = useSearchParams(); const k0 = sp.get('kind') as ListingKind | null
  const [kind, setKind] = useState<ListingKind | ''>(k0 && kinds.includes(k0) ? k0 : ''); const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [here, setHere] = useState<Coord | null>(null); const [city, setCity] = useState('')
  const items = useAsync((r) => r.listings({ kinds: kind ? [kind] : kinds, query: q }), [kind, q, kinds.join()])
  const all = items.data ?? []; const cities = [...new Set(all.map((l) => l.city).filter(Boolean))]
  const inCity = city ? all.filter((l) => l.city === city) : all
  const shown = here ? sortByDistance(inCity, here) : inCity.map((l) => ({ ...l, km: null as number | null }))
  const nearby = () => { if (here) { setHere(null); return } navigator.geolocation?.getCurrentPosition((p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setMsg(t('geo.denied'))) ?? setMsg(t('geo.denied')) }
  return (
    <section>
      <div className="lb-head"><h2>{t(titleKey)}</h2><Link className="btn" to={`/${basePath}/new`} data-testid="listing-new">＋ {t('listing.new')}</Link></div>
      <input className="lb-search" data-testid="listing-search" placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips" data-testid="listing-chips">
        {kinds.length > 1 && <>
          <button type="button" className={`chip${kind === '' ? ' on' : ''}`} onClick={() => setKind('')}>{t('common.all')}</button>
          {kinds.map((k) => <button key={k} type="button" className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>{kindName(k)}</button>)}
        </>}
        {cities.length > 0 && <select className={`chip${city ? ' on' : ''}`} value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('listing.city')}>
          <option value="">{t('listing.city')}</option>{cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>}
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
          <small className="lm">{[kindName(l.kind), l.city, l.km !== null ? distanceLabel(l.km) : ''].filter(Boolean).join(' · ')}</small>
          {l.desc && <p className="muted">{l.desc.slice(0, 120)}</p>}
          <p className="lp">{l.price}</p>
          <button type="button" className="lfav" aria-label="favorite" onClick={() => { fav.toggle(l.id).catch((e) => setMsg(t(errorKey(e)))) }}>{fav.has(l.id) ? '♥' : '♡'}</button>
        </li>
      ))}</ul>
    </section>
  )
}
