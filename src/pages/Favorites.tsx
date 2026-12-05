import { store, useStore } from '../core'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'

export default function Favorites() {
  const { t } = useI18n(); const refs = useStore(() => store.favorites())
  const items = refs.map((r) => r.startsWith('listing:') ? store.listing(r.slice(8)) : null).filter((x) => !!x)
  return <Gate><section><h2>{t('favorites.title')}</h2>{items.length === 0 && <p className="muted">{t('common.none')}</p>}
    <ul className="list">{items.map((l) => <li key={l!.id}><span>{l!.title}</span><button onClick={() => store.toggleFavorite(`listing:${l!.id}`)}>♥</button></li>)}</ul></section></Gate>
}
