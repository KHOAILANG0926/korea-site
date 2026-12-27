import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import type { Listing, Role } from '../data/types'
import type { AdminListingQuery, BulkAction, ListingPatch } from '../data/repo'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { useListingPath } from '../blocks'
import { reasonsOf, showValue, sourceFacts, statusOf } from './adminView'
import './adminMessages'
import '../listings/wageMessages'

const PAGE = 50
const SECTIONS = ['dash', 'review', 'reports', 'members', 'log', 'settings'] as const
type Filter = Required<Pick<AdminListingQuery, 'status' | 'reason' | 'source' | 'q'>>
/** 관리자 화면: 대시보드 · 공고 검수(수정·휴지통·일괄 처리·수집 검수) · 신고 · 회원(권한·정지) · 작업 이력 · 설정(환율).
 *  직원(staff)도 들어와 공고·신고를 다룬다. 권한·정지·작업 이력은 관리자만. 실제 권한·이력 기록은 DB(role·함수·트리거)가 강제한다.
 *  목록·숫자·거르기는 서버(DB 함수)가 전체 DB 기준으로 하고, 화면은 한 쪽(50건)씩 받는다. */
export default function AdminPage() {
  const { t } = useI18n(); const repo = useRepo(); const { me, isAdmin, isStaff, ready } = useSession(); const pathOf = useListingPath()
  const [tick, setTick] = useState(0); const refresh = () => setTick((n) => n + 1); const [msg, setMsg] = useState('')
  const [f, setF] = useState<Filter>({ status: '', reason: '', source: '', q: '' }); const [qText, setQText] = useState(''); const [page, setPage] = useState(0)
  const [sel, setSel] = useState<Set<string>>(new Set()); const [editing, setEditing] = useState<string | null>(null); const [inspect, setInspect] = useState<string | null>(null); const [logPage, setLogPage] = useState(0)
  useEffect(() => { const h = setTimeout(() => { if (qText !== f.q) { setF((x) => ({ ...x, q: qText })); setPage(0) } }, 300); return () => clearTimeout(h) }, [qText, f.q])
  const reports = useAsync(async (r) => (isStaff ? r.adminReports() : []), [me?.id, isStaff, tick])
  const members = useAsync(async (r) => (isStaff ? r.adminMembers() : []), [me?.id, isStaff, tick])
  const stats = useAsync(async (r) => (isStaff ? r.adminListingStats() : null), [me?.id, isStaff, tick])
  const list = useAsync(async (r) => (isStaff ? r.adminListings({ ...f, limit: PAGE, offset: page * PAGE }) : { rows: [], total: 0 }), [me?.id, isStaff, tick, f.status, f.reason, f.source, f.q, page])
  const log = useAsync(async (r) => (isAdmin ? r.adminActionLog(PAGE, logPage * PAGE) : { rows: [], total: 0 }), [me?.id, isAdmin, tick, logPage])
  const rates = useAsync((r) => r.exchangeRates().catch(() => []), [tick])
  const act = (p: Promise<unknown>, done?: string | ((v: unknown) => string)) => p.then((v) => { setMsg(typeof done === 'function' ? done(v) : done ? t(done) : ''); setEditing(null); setSel(new Set()); refresh() }, (e) => { setMsg(t(errorKey(e))); refresh() })
  if (!ready) return <p className="muted">{t('common.loading')}</p>
  if (!isStaff) return <p className="muted" data-testid="admin-denied">{t('err.forbidden')}</p>
  const st = stats.data; const rows = list.data?.rows ?? []; const total = list.data?.total ?? 0
  const go = (id: string) => document.getElementById(`adm-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  // 신규 가입: 오늘 0시부터 / 오늘을 포함한 7일(대표 2026-12-27 "가입 날짜 넣기")
  const joinedSince = (daysAgo: number) => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - daysAgo); return (members.data ?? []).filter((m) => m.createdAt >= from.getTime()).length }
  const label = { dash: 'adm.dash', review: 'adm.review', reports: 'admin.reports', members: 'admin.members', log: 'adm.log', settings: 'adm.settings' } as const
  const pick = (patch: Partial<Filter>) => { setF({ ...f, ...patch }); if (patch.q !== undefined) setQText(patch.q); setPage(0); setSel(new Set()) }
  const bulk = (ids: string[], a: BulkAction) => {
    let reason = ''; if (a === 'trash') { const r = window.prompt(t('adm.trashAsk')); if (r === null) return; reason = r }
    void act(repo.adminBulkListings(ids, a, reason), (n) => t('adm.bulkDone', { n: Number(n), skip: ids.length - Number(n) }))
  }
  const pageIds = rows.map((l) => l.id); const allOn = pageIds.length > 0 && pageIds.every((id) => sel.has(id))
  const toggle = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n) }
  const sources = [...new Set([...(st?.runs ?? []).map((g) => g.source), ...(f.source ? [f.source] : [])])]
  const pager = (p: number, n: number, set: (p: number) => void, id: string) => n > PAGE && (
    <p className="adm-pager" data-testid={id}><button type="button" className="btn--ghost" disabled={p === 0} onClick={() => set(p - 1)}>{t('adm.prev')}</button>
      <span>{t('adm.range', { a: p * PAGE + 1, b: Math.min(n, (p + 1) * PAGE), n })}</span>
      <button type="button" className="btn--ghost" disabled={(p + 1) * PAGE >= n} onClick={() => set(p + 1)}>{t('adm.next')}</button></p>)
  return (
    <section className="adm" data-testid="admin-page">
      <nav className="adm-side" aria-label={t('admin.title')}>
        <b>{t('admin.title')}</b>
        {SECTIONS.filter((s) => s !== 'log' || isAdmin).map((s) => <button type="button" key={s} onClick={() => go(s)}>{t(label[s])}</button>)}
      </nav>
      <div className="adm-main">
        {!isAdmin && <p className="adm-note" data-testid="admin-staff-note">{t('adm.youStaff')}</p>}
        {msg && <p className="adm-note" role="status" data-testid="admin-msg">{msg}</p>}

        <h2 id="adm-dash">{t('adm.dash')} <small className="muted">{t('adm.wholeDb')}</small></h2>
        <div className="adm-kpi" data-testid="admin-kpi">
          <button type="button" onClick={() => { pick({ status: 'public', reason: '' }); go('review') }}><small>{t('adm.public')}</small><b data-testid="admin-kpi-public">{st?.public ?? '…'}</b></button>
          <button type="button" className="warn" onClick={() => { pick({ status: 'hidden', reason: '' }); go('review') }}><small>{t('adm.hiddenN')}</small><b data-testid="admin-kpi-hidden">{st?.hidden ?? '…'}</b></button>
          <button type="button" onClick={() => { pick({ status: 'trash', reason: '' }); go('review') }}><small>{t('adm.trashN')}</small><b>{st?.trash ?? '…'}</b></button>
          <button type="button" onClick={() => go('reports')}><small>{t('adm.openReports')}</small><b>{st?.openReports ?? '…'}</b></button>
        </div>
        <div className="adm-two">
          <div className="adm-box"><h4>{t('adm.reasons')}</h4>
            {st && st.reasons.length === 0 && <p className="muted">{t('common.none')}</p>}
            {(st?.reasons ?? []).map(([r, n]) => <button type="button" key={r} className="adm-bar" onClick={() => { pick({ status: 'hidden', reason: r }); go('review') }}><span>{t(`rv.${r}`)}</span><i style={{ width: `${Math.max(4, (n / Math.max(1, st?.hidden ?? 1)) * 100)}%` }} /><b>{n}</b></button>)}
          </div>
          <div className="adm-box"><h4>{t('adm.collect')}</h4>
            {st && st.runs.length === 0 && <p className="muted">{t('adm.collectNone')}</p>}
            <ul className="adm-runs">{(st?.runs ?? []).map((g) => <li key={`${g.source}${g.day}`}><button type="button" className="adm-link" onClick={() => { pick({ source: g.source }); go('review') }}>{g.day} · {g.source}</button> · {t('adm.read')} {g.n} · {t('admin.hidden')} {g.hidden}</li>)}</ul>
            <p className="muted">{t('adm.today')}: {st?.today ?? '…'}</p>
          </div>
        </div>

        <h2 id="adm-review">{t('adm.review')} <small className="muted" data-testid="admin-total">{t('adm.shown', { n: total })}</small></h2>
        <div className="adm-filters">
          <select value={f.status} onChange={(e) => pick({ status: e.target.value as Filter['status'] })} data-testid="admin-f-status">
            <option value="">{t('adm.all')}</option><option value="public">{t('adm.st.public')}</option><option value="hidden">{t('adm.st.hidden')}</option><option value="trash">{t('adm.st.trash')}</option>
          </select>
          <select value={f.reason} onChange={(e) => pick({ reason: e.target.value })} data-testid="admin-f-reason">
            <option value="">{t('adm.anyReason')}</option>{(st?.reasons ?? []).map(([r]) => <option key={r} value={r}>{t(`rv.${r}`)}</option>)}
          </select>
          <select value={f.source} onChange={(e) => pick({ source: e.target.value })} data-testid="admin-f-source">
            <option value="">{t('adm.anySource')}</option>{sources.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input value={qText} placeholder={t('adm.search')} onChange={(e) => setQText(e.target.value)} data-testid="admin-f-q" />
        </div>
        <div className="adm-bulk" data-testid="admin-bulk">
          <label><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(pageIds))} data-testid="admin-sel-all" /> {t('adm.selPage')}</label>
          <span className="muted">{t('adm.selected', { n: sel.size })}</span>
          {(['publish', 'hide', 'trash', 'restore'] as const).map((a) => <button type="button" key={a} className={a === 'trash' ? 'btn--ghost adm-danger' : 'btn--ghost'} disabled={sel.size === 0} data-testid={`admin-bulk-${a}`} onClick={() => bulk([...sel], a)}>{t(`adm.bulk.${a}`)}</button>)}
        </div>
        <ul className="adm-rows" data-testid="admin-listings">{rows.map((l) => (
          <li key={l.id} className={`adm-row adm-row--${statusOf(l)}`}>
            <input type="checkbox" className="adm-check" aria-label={l.title} checked={sel.has(l.id)} onChange={() => toggle(l.id)} data-testid="admin-sel" />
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
              {statusOf(l) !== 'trash' && <button type="button" data-testid="admin-toggle" onClick={() => bulk([l.id], l.hidden ? 'publish' : 'hide')}>{l.hidden ? t('admin.unhide') : t('admin.hide')}</button>}
              <button type="button" className="btn--ghost" data-testid="admin-edit" onClick={() => setEditing(editing === l.id ? null : l.id)}>{t('adm.edit')}</button>
              <button type="button" className="btn--ghost" data-testid="admin-inspect" onClick={() => setInspect(inspect === l.id ? null : l.id)}>{t('adm.inspect')}</button>
              {statusOf(l) === 'trash'
                ? <button type="button" className="btn--ghost" data-testid="admin-restore" onClick={() => void act(repo.adminRestoreListing(l.id), 'adm.restored')}>{t('adm.restore')}</button>
                : <button type="button" className="btn--ghost adm-danger" data-testid="admin-trash" onClick={() => { const r = window.prompt(t('adm.trashAsk')); if (r !== null) void act(repo.adminTrashListing(l.id, r), 'adm.trashed') }}>{t('adm.trash')}</button>}
              <Link className="adm-view" to={pathOf(l)}>{t('adm.view')}</Link>
            </div>
            {inspect === l.id && <Inspect l={l} />}
            {editing === l.id && <EditForm l={l} onSave={(p) => void act(repo.adminEditListing(l.id, p, l.version), 'adm.saved')} onCancel={() => setEditing(null)} />}
          </li>
        ))}</ul>
        {pager(page, total, (p) => { setPage(p); setSel(new Set()) }, 'admin-pager')}

        <h2 id="adm-reports">{t('admin.reports')}</h2>
        {(reports.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
        <ul className="list">{(reports.data ?? []).map((r) => (
          <li key={r.id}><span>[{r.targetKind}] {r.reason} <small>({r.status})</small></span>
            <span>{(r.targetKind === 'question' || r.targetKind === 'answer') && <button data-testid="admin-hide-qna" onClick={() => void act(repo.removeQna(r.targetId))}>{t('admin.hide')}</button>}{r.targetKind === 'question' && <Link className="adm-view" to={`/qna/${r.targetId}`}>{t('adm.view')}</Link>}{r.targetKind === 'listing' && <button onClick={() => void act(repo.adminHideListing(r.targetId))}>{t('admin.hide')}</button>}{r.status === 'open' && <button onClick={() => void act(repo.adminResolveReport(r.id))}>{t('admin.resolve')}</button>}</span></li>
        ))}</ul>

        <h2 id="adm-members">{t('admin.members')} ({(members.data ?? []).length})</h2>
        <p data-testid="admin-new-members">{t('adm.newMembers', { a: joinedSince(0), b: joinedSince(6) })}</p>
        <p className="muted">{t('adm.staffNote')}</p>
        <ul className="list" data-testid="admin-members">{(members.data ?? []).map((m) => {
          const off = !!m.suspendedUntil && m.suspendedUntil > Date.now()
          return <li key={m.id} data-testid="admin-member"><span>{m.nickname} <small>{t(`adm.role.${m.role}`)} · {m.country} · {m.language} · {t('adm.joined', { d: new Date(m.createdAt).toLocaleDateString() })}{off ? ` · ${t('admin.suspended')}` : ''}</small></span>
            {isAdmin && m.id !== me?.id && <span>
              <select data-testid="admin-role" aria-label={t('adm.role')} value={m.role} onChange={(e) => void act(repo.adminSetRole(m.id, e.target.value as Role))}>
                {(['user', 'staff', 'admin'] as const).map((r) => <option key={r} value={r}>{t(`adm.role.${r}`)}</option>)}
              </select>
              {m.role !== 'admin' && <button data-testid="admin-suspend" onClick={() => void act(repo.adminSuspend(m.id, off ? null : Date.now() + 86_400_000))}>{off ? t('admin.unsuspend') : t('admin.suspend')}</button>}
            </span>}</li> })}</ul>

        {isAdmin && <>
          <h2 id="adm-log">{t('adm.log')} <small className="muted">{t('adm.shown', { n: log.data?.total ?? 0 })}</small></h2>
          {(log.data?.rows ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
          <ul className="adm-log" data-testid="admin-log">{(log.data?.rows ?? []).map((x) => (
            <li key={x.id} data-testid="admin-log-row">
              <div><b>{x.actor || x.actorId.slice(0, 8)}</b> · {t(`adm.act.${x.action}`)} · <small className="muted">{new Date(x.at).toLocaleString()}</small></div>
              <div className="muted">{x.listingId ? (x.listingTitle ?? x.listingId) : x.target ?? ''}{x.action === 'set_role' ? ` → ${t(`adm.role.${String(x.detail.role)}`)}` : ''}</div>
              {Object.keys(x.after).length > 0 && <table className="adm-diff"><tbody>{Object.keys(x.after).map((k) => (
                <tr key={k}><th>{k}</th><td className="adm-before">{showValue(x.before[k])}</td><td>→</td><td className="adm-after">{showValue(x.after[k])}</td></tr>))}</tbody></table>}
            </li>))}</ul>
          {pager(logPage, log.data?.total ?? 0, setLogPage, 'admin-log-pager')}
        </>}

        <h2 id="adm-settings">{t('adm.settings')} · {t('admin.rates')}</h2>
        <ul className="list" data-testid="admin-rates">{(rates.data ?? []).map((r) => (
          <li key={r.currency} data-testid="admin-rate"><span>1 {r.currency} = {r.vndPerUnit} ₫ <small>{r.source} · {new Date(r.updatedAt).toLocaleDateString()}</small></span></li>
        ))}</ul>
        <p className="muted" data-testid="admin-rate-auto">{t('admin.rateAuto')}</p>
      </div>
    </section>
  )
}

function EditForm({ l, onSave, onCancel }: { l: Listing; onSave: (p: ListingPatch) => void; onCancel: () => void }) {
  const { t } = useI18n(); const start = { title: l.title, price: l.price, city: l.city, address: l.address, desc: l.desc }; const [v, setV] = useState(start)
  const field = (k: keyof typeof v, area = false) => <label className="adm-field"><span>{t(`adm.f.${k}`)}</span>{area
    ? <textarea rows={8} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    : <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} data-testid={`admin-edit-${k}`} />}</label>
  // 바뀐 칸만 보낸다(남이 다른 칸을 고쳤어도 그 칸을 옛 값으로 되돌리지 않음). 읽은 뒤 누가 고쳤으면 저장은 거절된다(conflict).
  const changed = (Object.keys(v) as (keyof typeof v)[]).filter((k) => v[k] !== start[k])
  return (
    <form className="adm-edit" onSubmit={(e) => { e.preventDefault(); if (changed.length) onSave(Object.fromEntries(changed.map((k) => [k, v[k]]))); else onCancel() }}>
      {field('title')}{field('price')}{field('city')}{field('address')}{field('desc', true)}
      <div className="adm-acts"><button type="submit" data-testid="admin-edit-save">{t('adm.save')}</button><button type="button" className="btn--ghost" onClick={onCancel}>{t('adm.cancel')}</button></div>
    </form>
  )
}

/** 수집 검수: 수집원 · 원문 · 추출 결과(현재 값과 나란히). 원문 주소(링크)는 보이지 않는다. */
function Inspect({ l }: { l: Listing }) {
  const { t } = useI18n(); const a = l.attrs ?? {}; const ex = (a.extracted ?? {}) as Record<string, unknown>
  const raw = typeof a.source_text === 'string' ? a.source_text : l.desc
  const now: Record<string, unknown> = { title: l.title, company: a.company, region: l.city, address: l.address, price: l.price, job: '', contact: '' }
  if (typeof a.source !== 'string') return <div className="adm-inspect" data-testid="admin-inspect-panel"><p className="muted">{t('adm.notCollected')}</p></div>
  return (
    <div className="adm-inspect" data-testid="admin-inspect-panel">
      <section><h5>{t('adm.ins.source')}</h5><dl>{sourceFacts(a).map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl></section>
      <section><h5>{typeof a.source_text === 'string' ? t('adm.ins.raw') : t('adm.ins.rawNow')}</h5><pre data-testid="admin-inspect-raw">{raw || '—'}</pre></section>
      <section><h5>{t('adm.ins.extracted')}</h5><table className="adm-diff"><thead><tr><th /><th>{t('adm.ins.read')}</th><th>{t('adm.ins.now')}</th></tr></thead><tbody>
        {Object.keys({ ...now, ...ex }).map((k) => <tr key={k} className={ex[k] !== undefined && now[k] && showValue(ex[k]) !== showValue(now[k]) ? 'adm-diff--changed' : ''}><th>{k}</th><td>{showValue(ex[k])}</td><td>{now[k] === '' ? '' : showValue(now[k])}</td></tr>)}
      </tbody></table></section>
    </div>
  )
}
