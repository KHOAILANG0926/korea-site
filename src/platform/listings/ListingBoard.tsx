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
export default function ListingBoard({ kinds, basePath, titleKey, noteKey }: { kinds: ListingKind[]; basePath: string; titleKey: TextKey; noteKey: TextKey }) {
  const { t } = useI18n(); const fav = useFavorites(); const kindOf = useKindDef(); const kindName = (k: string) => t(kindOf(k)?.labelKey ?? k)
  const [sp] = useSearchParams(); const k0 = sp.get('kind') as ListingKind | null
  const [kind, setKind] = useState<ListingKind | ''>(k0 && kinds.includes(k0) ? k0 : ''); const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [here, setHere] = useState<Coord | null>(null)
  const items = useAsync((r) => r.listings({ kinds: kind ? [kind] : kinds, query: q }), [kind, q, kinds.join()])
  const shown = here ? sortByDistance(items.data ?? [], here) : (items.data ?? []).map((l) => ({ ...l, km: null as number | null }))
  const nearby = () => { if (here) { setHere(null); return } navigator.geolocation?.getCurrentPosition((p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setMsg(t('geo.denied'))) ?? setMsg(t('geo.denied')) }
  return (
    <section>
      <h2>{t(titleKey)}</h2><p className="muted">{t(noteKey)}</p>
      <div className="row">
        <input data-testid="listing-search" placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        {kinds.length > 1 && <select value={kind} onChange={(e) => setKind(e.target.value as ListingKind | '')}>
          <option value="">{t('common.all')}</option>{kinds.map((k) => <option key={k} value={k}>{kindName(k)}</option>)}
        </select>}
        {'geolocation' in navigator && <button type="button" data-testid="listing-nearby" onClick={nearby}>{here ? '✔ ' : ''}📍 {t('geo.nearby')}</button>}
        <Link className="btn" to={`/${basePath}/new`} data-testid="listing-new">＋ {t('listing.new')}</Link>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {items.loading && <p className="muted">{t('common.loading')}</p>}
      {!items.loading && (items.data ?? []).length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}</p>}
      <ul className="cards">{shown.map((l) => (
        <li key={l.id} className="card" data-testid="listing">
          {l.imageUrl && <img className="thumb" src={l.imageUrl} alt="" />}
          <Link to={`/${basePath}/${l.id}`} data-testid="listing-link"><b>{l.title}</b></Link> <small>{kindName(l.kind)} · {l.city} · {l.price}{l.km !== null && ` · ${distanceLabel(l.km)}`}</small>
          <p>{l.desc.slice(0, 120)}</p>
          <button onClick={() => { fav.toggle(l.id).catch((e) => setMsg(t(errorKey(e)))) }}>{fav.has(l.id) ? '♥' : '♡'}</button>
        </li>
      ))}</ul>
    </section>
  )
}
