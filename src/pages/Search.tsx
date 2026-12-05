import { Link, useSearchParams } from 'react-router-dom'
import { store, useStore } from '../core'
import { useI18n } from '../i18n'

export default function Search() {
  const { t } = useI18n(); const [p] = useSearchParams(); const q = p.get('q') ?? ''
  const r = useStore(() => store.search(q))
  const empty = !r.listings.length && !r.people.length && !r.rooms.length
  return (
    <section>
      <h2>“{q}”</h2>
      {empty && <p className="muted" data-testid="search-empty">{t('search.empty')}</p>}
      {r.listings.length > 0 && <><h3>{t('search.listings')}</h3><ul className="list">{r.listings.map((l) => <li key={l.id}><Link to={`/${l.kind === 'job' ? 'jobs' : 'living'}`}>{l.title}</Link><small>{t(`kind.${l.kind}` as const)}</small></li>)}</ul></>}
      {r.people.length > 0 && <><h3>{t('search.people')}</h3><ul className="list">{r.people.map((c) => <li key={c.memberId}><Link to="/plaza/people">{c.name}</Link><small>{c.city}</small></li>)}</ul></>}
      {r.rooms.length > 0 && <><h3>{t('search.rooms')}</h3><ul className="list">{r.rooms.map((x) => <li key={x.id}><Link to={`/chat/${x.id}`}>{x.title}</Link></li>)}</ul></>}
    </section>
  )
}
