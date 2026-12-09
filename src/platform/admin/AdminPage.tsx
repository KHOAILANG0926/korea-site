import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'

/** 관리자(공통): 신고 목록·처리·글 숨기기. 권한은 DB(role='admin')가 정한다. */
export default function AdminPage() {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession()
  const admin = useAsync((r) => r.isAdmin(), [me?.id]); const reports = useAsync(async (r) => ((await r.isAdmin()) ? r.adminReports() : []), [me?.id])
  if (admin.loading) return <p className="muted">{t('common.loading')}</p>
  if (!admin.data) return <p className="muted" data-testid="admin-denied">{t('err.forbidden')}</p>
  return (
    <section data-testid="admin-page">
      <h2>{t('admin.title')} · {t('admin.reports')}</h2>
      {(reports.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list">{(reports.data ?? []).map((r) => (
        <li key={r.id}><span>[{r.targetKind}] {r.reason} <small>({r.status})</small></span>
          <span>{r.targetKind === 'listing' && <button onClick={() => void repo.adminHideListing(r.targetId)}>{t('admin.hide')}</button>}{r.status === 'open' && <button onClick={() => void repo.adminResolveReport(r.id)}>{t('admin.resolve')}</button>}</span></li>
      ))}</ul>
    </section>
  )
}
