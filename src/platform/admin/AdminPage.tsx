import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import type { Listing, Role } from '../data/types'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { useListingPath } from '../blocks'
import { dashboard, filterListings, reasonsOf, statusOf, type AdminFilter } from './adminView'
import './adminMessages'
import '../listings/wageMessages'

const PAGE = 50
const SECTIONS = ['dash', 'review', 'reports', 'members', 'settings'] as const
/** 관리자 화면: 대시보드 · 공고 검수(수정·휴지통) · 신고 · 회원(권한·정지) · 설정(환율).
 *  직원(staff)도 들어와 공고·신고를 다룬다. 권한·정지는 관리자만(버튼도 관리자에게만). 실제 권한은 DB(role)가 정한다. */
export default function AdminPage() {
  const { t } = useI18n(); const repo = useRepo(); const { me, isAdmin, isStaff, ready } = useSession(); const pathOf = useListingPath()
  const [tick, setTick] = useState(0); const refresh = () => setTick((n) => n + 1); const [msg, setMsg] = useState('')
  const reports = useAsync(async (r) => (isStaff ? r.adminReports() : []), [me?.id, isStaff, tick])
  const members = useAsync(async (r) => (isStaff ? r.adminMembers() : []), [me?.id, isStaff, tick])
  const listings = useAsync(async (r) => (isStaff ? r.adminListings() : []), [me?.id, isStaff, tick])
  const rates = useAsync((r) => r.exchangeRates().catch(() => []), [tick])
  const [f, setF] = useState<AdminFilter>({ status: '', reason: '', q: '' }); const [shown, setShown] = useState(PAGE); const [editing, setEditing] = useState<string | null>(null)
  const all = listings.data ?? []
  const dash = useMemo(() => dashboard(all), [all])
  const rows = useMemo(() => filterListings(all, f), [all, f])
  const act = (p: Promise<unknown>, done?: string) => p.then(() => { setMsg(done ? t(done) : ''); setEditing(null); refresh() }, (e) => setMsg(t(errorKey(e))))
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (!isStaff) return <p className="muted" data-testid="admin-denied">{t('err.forbidden')}</p>
  const openReports = (reports.data ?? []).filter((r) => r.status === 'open').length
  const go = (id: string) => document.getElementById(`adm-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const label = { dash: 'adm.dash', review: 'adm.review', reports: 'admin.reports', members: 'admin.members', settings: 'adm.settings' } as const
  const pick = (patch: Partial<AdminFilter>) => { setF({ ...f, ...patch }); setShown(PAGE) }
  return (
    <section className="adm" data-testid="admin-page">
      <nav className="adm-side" aria-label={t('admin.title')}>
        <b>{t('admin.title')}</b>
        {SECTIONS.map((s) => <button type="button" key={s} onClick={() => go(s)}>{t(label[s])}</button>)}
      </nav>
      <div className="adm-main">
        {!isAdmin && <p className="adm-note" data-testid="admin-staff-note">{t('adm.youStaff')}</p>}
        {msg && <p className="adm-note" role="status" data-testid="admin-msg">{msg}</p>}

        <h2 id="adm-dash">{t('adm.dash')}</h2>
        <div className="adm-kpi" data-testid="admin-kpi">
          <button type="button" onClick={() => { pick({ status: 'public', reason: '' }); go('review') }}><small>{t('adm.public')}</small><b>{dash.count.public}</b></button>
          <button type="button" className="warn" onClick={() => { pick({ status: 'hidden', reason: '' }); go('review') }}><small>{t('adm.hiddenN')}</small><b>{dash.count.hidden}</b></button>
          <button type="button" onClick={() => { pick({ status: 'trash', reason: '' }); go('review') }}><small>{t('adm.trashN')}</small><b>{dash.count.trash}</b></button>
          <button type="button" onClick={() => go('reports')}><small>{t('adm.openReports')}</small><b>{openReports}</b></button>
        </div>
        <div className="adm-two">
          <div className="adm-box"><h4>{t('adm.reasons')}</h4>
            {dash.reasons.length === 0 && <p className="muted">{t('common.none')}</p>}
            {dash.reasons.map(([r, n]) => <button type="button" key={r} className="adm-bar" onClick={() => { pick({ status: 'hidden', reason: r }); go('review') }}><span>{t(`rv.${r}`)}</span><i style={{ width: `${Math.max(4, (n / Math.max(1, dash.count.hidden)) * 100)}%` }} /><b>{n}</b></button>)}
          </div>
          <div className="adm-box"><h4>{t('adm.collect')}</h4>
            {dash.runs.length === 0 && <p className="muted">{t('adm.collectNone')}</p>}
            <ul className="adm-runs">{dash.runs.map((g) => <li key={`${g.source}${g.day}`}>{g.day} · {g.source} · {t('adm.read')} {g.n} · {t('admin.hidden')} {g.hidden}</li>)}</ul>
            <p className="muted">{t('adm.today')}: {dash.count.today}</p>
          </div>
        </div>

        <h2 id="adm-review">{t('adm.review')} <small className="muted">{t('adm.shown', { n: rows.length })}</small></h2>
        <div className="adm-filters">
          <select value={f.status} onChange={(e) => pick({ status: e.target.value as AdminFilter['status'] })} data-testid="admin-f-status">
            <option value="">{t('adm.all')}</option><option value="public">{t('adm.st.public')}</option><option value="hidden">{t('adm.st.hidden')}</option><option value="trash">{t('adm.st.trash')}</option>
          </select>
          <select value={f.reason} onChange={(e) => pick({ reason: e.target.value })} data-testid="admin-f-reason">
            <option value="">{t('adm.anyReason')}</option>{dash.reasons.map(([r]) => <option key={r} value={r}>{t(`rv.${r}`)}</option>)}
          </select>
          <input value={f.q} placeholder={t('adm.search')} onChange={(e) => pick({ q: e.target.value })} data-testid="admin-f-q" />
        </div>
        <ul className="adm-rows" data-testid="admin-listings">{rows.slice(0, shown).map((l) => (
          <li key={l.id} className={`adm-row adm-row--${statusOf(l)}`}>
            <div className="adm-row-main">
              <b>{l.title}</b>
              <small className="muted">{[typeof l.attrs.company === 'string' ? l.attrs.company : '', l.city, new Date(l.createdAt).toLocaleDateString()].filter(Boolean).join(' · ')}
                {typeof l.attrs.source === 'string' && <span data-testid="admin-ingest"> · {t('admin.source')}: {l.attrs.source}</span>}</small>
              <span className="adm-tags">
                <span className={`adm-st adm-st--${statusOf(l)}`}>({t(`adm.st.${statusOf(l)}`)})</span>
                {reasonsOf(l).map((r) => <span key={r} className="adm-reason">{t(`rv.${r}`)}</span>)}
                {statusOf(l) === 'trash' && <span className="adm-reason">{String((l.attrs.trashed as { reason?: string })?.reason ?? '')}</span>}
              </span>
            </div>
            <div className="adm-acts">
              {statusOf(l) !== 'trash' && <button type="button" data-testid="admin-toggle" onClick={() => void act(repo.adminSetHidden(l.id, !l.hidden))}>{l.hidden ? t('admin.unhide') : t('admin.hide')}</button>}
              <button type="button" className="btn--ghost" data-testid="admin-edit" onClick={() => setEditing(editing === l.id ? null : l.id)}>{t('adm.edit')}</button>
              {statusOf(l) === 'trash'
                ? <button type="button" className="btn--ghost" data-testid="admin-restore" onClick={() => void act(repo.adminRestoreListing(l.id), 'adm.restored')}>{t('adm.restore')}</button>
                : <button type="button" className="btn--ghost adm-danger" data-testid="admin-trash" onClick={() => { const r = window.prompt(t('adm.trashAsk')); if (r !== null) void act(repo.adminTrashListing(l.id, r), 'adm.trashed') }}>{t('adm.trash')}</button>}
              <Link className="adm-view" to={pathOf(l)}>{t('adm.view')}</Link>
            </div>
            {editing === l.id && <EditForm l={l} onSave={(p) => void act(repo.adminEditListing(l.id, p), 'adm.saved')} onCancel={() => setEditing(null)} />}
          </li>
        ))}</ul>
        {rows.length > shown && <p><button type="button" className="btn btn--ghost" onClick={() => setShown(shown + PAGE)}>{t('adm.more')}</button></p>}

        <h2 id="adm-reports">{t('admin.reports')}</h2>
        {(reports.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
        <ul className="list">{(reports.data ?? []).map((r) => (
          <li key={r.id}><span>[{r.targetKind}] {r.reason} <small>({r.status})</small></span>
            <span>{r.targetKind === 'listing' && <button onClick={() => void act(repo.adminHideListing(r.targetId))}>{t('admin.hide')}</button>}{r.status === 'open' && <button onClick={() => void act(repo.adminResolveReport(r.id))}>{t('admin.resolve')}</button>}</span></li>
        ))}</ul>

        <h2 id="adm-members">{t('admin.members')} ({(members.data ?? []).length})</h2>
        <p className="muted">{t('adm.staffNote')}</p>
        <ul className="list" data-testid="admin-members">{(members.data ?? []).map((m) => {
          const off = !!m.suspendedUntil && m.suspendedUntil > Date.now()
          return <li key={m.id} data-testid="admin-member"><span>{m.nickname} <small>{t(`adm.role.${m.role}`)} · {m.country} · {m.language}{off ? ` · ${t('admin.suspended')}` : ''}</small></span>
            {isAdmin && m.id !== me?.id && <span>
              <select data-testid="admin-role" aria-label={t('adm.role')} value={m.role} onChange={(e) => void act(repo.adminSetRole(m.id, e.target.value as Role))}>
                {(['user', 'staff', 'admin'] as const).map((r) => <option key={r} value={r}>{t(`adm.role.${r}`)}</option>)}
              </select>
              {m.role !== 'admin' && <button data-testid="admin-suspend" onClick={() => void act(repo.adminSuspend(m.id, off ? null : Date.now() + 86_400_000))}>{off ? t('admin.unsuspend') : t('admin.suspend')}</button>}
            </span>}</li> })}</ul>

        <h2 id="adm-settings">{t('adm.settings')} · {t('admin.rates')}</h2>
        <ul className="list" data-testid="admin-rates">{(rates.data ?? []).map((r) => (
          <li key={r.currency} data-testid="admin-rate"><span>1 {r.currency} = {r.vndPerUnit} ₫ <small>{r.source} · {new Date(r.updatedAt).toLocaleDateString()}</small></span></li>
        ))}</ul>
        <p className="muted" data-testid="admin-rate-auto">{t('admin.rateAuto')}</p>
      </div>
    </section>
  )
}

function EditForm({ l, onSave, onCancel }: { l: Listing; onSave: (p: { title: string; price: string; city: string; address: string; desc: string }) => void; onCancel: () => void }) {
  const { t } = useI18n(); const [v, setV] = useState({ title: l.title, price: l.price, city: l.city, address: l.address, desc: l.desc })
  const field = (k: keyof typeof v, area = false) => <label className="adm-field"><span>{t(`adm.f.${k}`)}</span>{area
    ? <textarea rows={8} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    : <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} data-testid={`admin-edit-${k}`} />}</label>
  return (
    <form className="adm-edit" onSubmit={(e) => { e.preventDefault(); onSave(v) }}>
      {field('title')}{field('price')}{field('city')}{field('address')}{field('desc', true)}
      <div className="adm-acts"><button type="submit" data-testid="admin-edit-save">{t('adm.save')}</button><button type="button" className="btn--ghost" onClick={onCancel}>{t('adm.cancel')}</button></div>
    </form>
  )
}
