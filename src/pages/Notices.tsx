import { store, useStore } from '../core'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'

export default function Notices() {
  const { t } = useI18n(); const list = useStore(() => store.notices())
  return <Gate><section><h2>{t('notices.title')}</h2><button onClick={() => store.markNoticesRead()}>{t('notices.markRead')}</button>
    {list.length === 0 && <p className="muted">{t('common.none')}</p>}<ul className="list">{list.map((n) => <li key={n.id} style={{ fontWeight: n.read ? 400 : 700 }}>{n.text}</li>)}</ul></section></Gate>
}
