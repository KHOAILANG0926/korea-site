import { useState } from 'react'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import '../listings/wageMessages'

/** 관리자(공통): 신고 목록·처리·글 숨기기. 권한은 DB(role='admin')가 정한다. */
export default function AdminPage() {
  const { t } = useI18n(); const repo = useRepo(); const { me, isAdmin, ready } = useSession()
  const [tick, setTick] = useState(0); const refresh = () => setTick((n) => n + 1)
  const reports = useAsync(async (r) => (isAdmin ? r.adminReports() : []), [me?.id, isAdmin, tick])
  const members = useAsync(async (r) => (isAdmin ? r.adminMembers() : []), [me?.id, isAdmin, tick])
  const listings = useAsync(async (r) => (isAdmin ? r.adminListings() : []), [me?.id, isAdmin, tick])
  const rates = useAsync((r) => r.exchangeRates().catch(() => []), [tick])
  const [rate, setRate] = useState({ cur: '', vnd: '', src: '' }); const [rateMsg, setRateMsg] = useState('')
  const saveRate = async () => {
    const cur = rate.cur.trim().toUpperCase(); const vnd = Number(rate.vnd)
    if (!/^[A-Z]{3}$/.test(cur) || cur === 'VND' || !(vnd > 0 && vnd < 1e6)) { setRateMsg(t('admin.rateBad')); return }
    try { await repo.adminSetRate(cur, vnd, rate.src.trim()); setRate({ cur: '', vnd: '', src: '' }); setRateMsg(''); refresh() } catch { setRateMsg(t('admin.rateBad')) }
  }
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (!isAdmin) return <p className="muted" data-testid="admin-denied">{t('err.forbidden')}</p>
  return (
    <section data-testid="admin-page">
      <h2>{t('admin.title')} · {t('admin.reports')}</h2>
      {(reports.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list">{(reports.data ?? []).map((r) => (
        <li key={r.id}><span>[{r.targetKind}] {r.reason} <small>({r.status})</small></span>
          <span>{r.targetKind === 'listing' && <button onClick={() => void repo.adminHideListing(r.targetId).then(refresh)}>{t('admin.hide')}</button>}{r.status === 'open' && <button onClick={() => void repo.adminResolveReport(r.id)}>{t('admin.resolve')}</button>}</span></li>
      ))}</ul>
      <h2>{t('admin.members')} ({(members.data ?? []).length})</h2>
      <ul className="list" data-testid="admin-members">{(members.data ?? []).map((m) => {
        const off = !!m.suspendedUntil && m.suspendedUntil > Date.now()
        return <li key={m.id} data-testid="admin-member"><span>{m.nickname} <small>{m.role === 'admin' ? '★ ' : ''}{m.country} · {m.language}{off ? ` · ${t('admin.suspended')}` : ''}</small></span>
          {m.id !== me?.id && <span>
            <button data-testid="admin-role" onClick={() => void repo.adminSetRole(m.id, m.role === 'admin' ? 'user' : 'admin').then(refresh)}>{m.role === 'admin' ? t('admin.makeUser') : t('admin.makeAdmin')}</button>
            {m.role !== 'admin' && <button data-testid="admin-suspend" onClick={() => void repo.adminSuspend(m.id, off ? null : Date.now() + 86_400_000).then(refresh)}>{off ? t('admin.unsuspend') : t('admin.suspend')}</button>}
          </span>}</li> })}</ul>
      <h2>{t('admin.listings')}</h2>
      {(listings.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list" data-testid="admin-listings">{(listings.data ?? []).map((l) => (
        <li key={l.id}><span>[{l.kind}] {l.title}{l.hidden && <small> ({t('admin.hidden')})</small>}</span>
          <span><button data-testid="admin-toggle" onClick={() => void repo.adminSetHidden(l.id, !l.hidden).then(refresh)}>{l.hidden ? t('admin.unhide') : t('admin.hide')}</button></span></li>
      ))}</ul>
      <h2>{t('admin.rates')}</h2>
      <ul className="list" data-testid="admin-rates">{(rates.data ?? []).map((r) => (
        <li key={r.currency} data-testid="admin-rate"><span>1 {r.currency} = {r.vndPerUnit} ₫ <small>{r.source} · {new Date(r.updatedAt).toLocaleDateString()}</small></span></li>
      ))}</ul>
      <div className="row">
        <input data-testid="admin-rate-cur" placeholder={t('admin.rateCur')} value={rate.cur} maxLength={3} onChange={(e) => setRate({ ...rate, cur: e.target.value })} />
        <input data-testid="admin-rate-vnd" type="number" min={0} step="any" placeholder={t('admin.rateVnd')} value={rate.vnd} onChange={(e) => setRate({ ...rate, vnd: e.target.value })} />
        <input data-testid="admin-rate-src" placeholder={t('admin.rateSource')} value={rate.src} maxLength={80} onChange={(e) => setRate({ ...rate, src: e.target.value })} />
        <button data-testid="admin-rate-save" onClick={() => void saveRate()}>{t('admin.rateSave')}</button>
      </div>
      {rateMsg && <p className="muted" data-testid="admin-rate-msg">{rateMsg}</p>}
    </section>
  )
}
