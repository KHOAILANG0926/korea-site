import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import type { ListingKind } from '../data/types'
import { useI18n, type MsgKey } from '../i18n'
import { errorKey } from '../ui/errorText'

/** 일자리·생활이 같이 쓰는 등록물 목록. 서비스는 종류(kinds)와 주소만 다르다. */
export default function ListingBoard({ kinds, basePath, titleKey, noteKey }: { kinds: ListingKind[]; basePath: string; titleKey: MsgKey; noteKey: MsgKey }) {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession()
  const [sp] = useSearchParams(); const k0 = sp.get('kind') as ListingKind | null
  const [kind, setKind] = useState<ListingKind | ''>(k0 && kinds.includes(k0) ? k0 : ''); const [q, setQ] = useState(''); const [msg, setMsg] = useState('')
  const items = useAsync((r) => r.listings({ kinds: kind ? [kind] : kinds, query: q }), [kind, q, kinds.join()])
  const favs = useAsync(async (r) => (me ? r.favoriteIds() : []), [me?.id]).data ?? []
  return (
    <section>
      <h2>{t(titleKey)}</h2><p className="muted">{t(noteKey)}</p>
      <div className="row">
        <input data-testid="listing-search" placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        {kinds.length > 1 && <select value={kind} onChange={(e) => setKind(e.target.value as ListingKind | '')}>
          <option value="">{t('common.all')}</option>{kinds.map((k) => <option key={k} value={k}>{t(`kind.${k}` as const)}</option>)}
        </select>}
        <Link className="btn" to={`/${basePath}/new`} data-testid="listing-new">＋ {t('listing.new')}</Link>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {items.loading && <p className="muted">{t('common.loading')}</p>}
      {!items.loading && (items.data ?? []).length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}</p>}
      <ul className="cards">{(items.data ?? []).map((l) => (
        <li key={l.id} className="card" data-testid="listing">
          {l.imageUrl && <img className="thumb" src={l.imageUrl} alt="" />}
          <Link to={`/${basePath}/${l.id}`} data-testid="listing-link"><b>{l.title}</b></Link> <small>{t(`kind.${l.kind}` as const)} · {l.city} · {l.price}</small>
          <p>{l.desc.slice(0, 120)}</p>
          <button onClick={() => { repo.toggleFavorite(`listing:${l.id}`).catch((e) => setMsg(t(errorKey(e)))) }}>{favs.includes(`listing:${l.id}`) ? '♥' : '♡'}</button>
        </li>
      ))}</ul>
    </section>
  )
}
