import { useState } from 'react'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'

/** 관리자(공통): 신고 목록·처리·글 숨기기. 권한은 DB(role='admin')가 정한다. */
export default function AdminPage() {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession()
  const [tick, setTick] = useState(0); const refresh = () => setTick((n) => n + 1)
  const admin = useAsync((r) => r.isAdmin(), [me?.id]); const reports = useAsync(async (r) => ((await r.isAdmin()) ? r.adminReports() : []), [me?.id, tick])
  const members = useAsync(async (r) => ((await r.isAdmin()) ? r.adminMembers() : []), [me?.id])
  const listings = useAsync(async (r) => ((await r.isAdmin()) ? r.adminListings() : []), [me?.id, tick])
  if (admin.loading) return <p className="muted">{t('common.loading')}</p>
  if (!admin.data) return <p className="muted" data-testid="admin-denied">{t('err.forbidden')}</p>
  return (
    <section data-testid="admin-page">
      <h2>{t('admin.title')} · {t('admin.reports')}</h2>
      {(reports.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list">{(reports.data ?? []).map((r) => (
        <li key={r.id}><span>[{r.targetKind}] {r.reason} <small>({r.status})</small></span>
          <span>{r.targetKind === 'listing' && <button onClick={() => void repo.adminHideListing(r.targetId).then(refresh)}>{t('admin.hide')}</button>}{r.status === 'open' && <button onClick={() => void repo.adminResolveReport(r.id)}>{t('admin.resolve')}</button>}</span></li>
      ))}</ul>
      <h2>{t('admin.members')} ({(members.data ?? []).length})</h2>
      <ul className="list" data-testid="admin-members">{(members.data ?? []).map((m) => <li key={m.id}><span>{m.nickname} <small>{m.country} · {m.language}</small></span></li>)}</ul>
      <h2>{t('admin.listings')}</h2>
      {(listings.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list" data-testid="admin-listings">{(listings.data ?? []).map((l) => (
        <li key={l.id}><span>[{l.kind}] {l.title}{l.hidden && <small> ({t('admin.hidden')})</small>}</span>
          <span><button data-testid="admin-toggle" onClick={() => void repo.adminSetHidden(l.id, !l.hidden).then(refresh)}>{l.hidden ? t('admin.unhide') : t('admin.hide')}</button></span></li>
      ))}</ul>
    </section>
  )
}
