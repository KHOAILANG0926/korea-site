// 간편 지원 · 지원 현황 · 채용 관리: 지원 기록 하나를 지원자와 작성자가 같이 본다(저장소 ApplicationRepo).
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './jobMessages'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { isExpired, type Application, type Listing, type RecruitPeriod } from '../data/types'
import { useI18n } from '../i18n'
import { useJobTitles } from './useJobTitles'
import Gate from '../ui/Gate'
import { errorKey } from '../ui/errorText'
import { listingRef } from './ref'

const day = (ms: number, lang: string) => new Date(ms).toLocaleDateString(lang)
const ymd = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** 'YYYY-MM-DD' → 그날 끝(현지 시각). 형식이 아니면 null. */
export const endOfDay = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59).getTime() : null }

/** 모집 기간 표시: 마감일 / 원문 마감 글자(채용시까지 등, 수집 공고) / 상시 채용 / 마감일 미기재(원문·업체가 정한 그대로, 임의로 채우지 않음).
 *  작성자는 날짜 지정(상한 없음)·상시 채용·미기재·채용 마감을 직접 정한다. 기본 기간·자동 연장 없음. */
/** 모집 기간 한 줄. bare = 이미 '모집 마감' 이름표가 붙은 칸 안이라 값만(이름표 겹침 방지). */
export function ExpiryLine({ listing, mine, onDone, testid, bare }: { listing: Listing; mine: boolean; onDone: (msg: string) => void; testid: string; bare?: boolean }) {
  const { t, language } = useI18n(); const repo = useRepo(); const [v, setV] = useState('')
  const l = listing; const closed = isExpired(l); const period = typeof l.attrs.period_text === 'string' ? l.attrs.period_text : ''; const always = !l.expiresAt && !!l.alwaysOpen; const none = !l.expiresAt && !l.alwaysOpen
  const set = (p: RecruitPeriod, done: string) => repo.setRecruitPeriod(l.id, p).then(() => onDone(t(done)), (e) => onDone(t(errorKey(e))))
  return <p className="muted" data-testid={testid}>
    <span data-testid={`${testid}-text`}>{closed ? t('expiry.closed') : l.expiresAt ? (bare ? day(l.expiresAt, language) : t('expiry.until', { d: day(l.expiresAt, language) })) : period ? (bare ? period : t('expiry.text', { d: period })) : always ? t('expiry.always') : t('expiry.none')}</span>
    {mine && <> <input type="date" aria-label={t('expiry.field')} data-testid="expiry-date" value={v} min={ymd(Date.now())} onChange={(e) => setV(e.target.value)} />
      <button className="btn btn--ghost" data-testid="expiry-save" disabled={!endOfDay(v)} onClick={() => { const at = endOfDay(v); if (at) void set({ expiresAt: at, alwaysOpen: false }, 'expiry.saved') }}>{t('expiry.save')}</button>
      {!always && <button className="btn btn--ghost" data-testid="expiry-open" onClick={() => void set({ expiresAt: null, alwaysOpen: true }, 'expiry.setOpen')}>{t('expiry.open')}</button>}
      {!none && <button className="btn btn--ghost" data-testid="expiry-unset" onClick={() => void set({ expiresAt: null, alwaysOpen: false }, 'expiry.setNone')}>{t('expiry.unset')}</button>}
      {!closed && <button className="btn btn--ghost" data-testid="expiry-close" onClick={() => void set({ expiresAt: Date.now(), alwaysOpen: false }, 'expiry.setClosed')}>{t('expiry.close')}</button>}</>}
  </p>
}
const Status = ({ a }: { a: Application }) => { const { t } = useI18n(); return <b className={`app-status app-status--${a.status}`} data-testid="app-status">{t(`apply.status.${a.status}`)}</b> }

/** 상세 화면의 간편 지원(지원자) / 지원자 수·채용 관리 바로가기(작성자). */
/** autoOpen = 목록의 '지원하기'로 들어온 경우(?apply=1) 바로 지원 글 칸을 연다. */
export function ApplyBox({ listing, basePath, autoOpen = false }: { listing: Listing; basePath: string; autoOpen?: boolean }) {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession(); const nav = useNavigate()
  const mine = me?.id === listing.ownerId
  const apps = useAsync(async (r) => (!me ? [] : mine ? (await r.receivedApplications()).filter((a) => a.listingId === listing.id) : (await r.myApplications()).filter((a) => a.listingId === listing.id)), [me?.id, listing.id, mine])
  const [open, setOpen] = useState(autoOpen && !isExpired(listing)); const [text, setText] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  // 수집 공고(운영자 계정 이름)는 작성자에게도 외부 공고 안내 — 간편 지원·채용 관리 대상이 아님
  if ('source' in listing.attrs) return <p className="muted" data-testid="apply-external">{t('apply.external')}</p>
  if (mine) { const n = (apps.data ?? []).filter((a) => a.status !== 'withdrawn').length; return <p><Link to={`/${basePath}/hiring`} data-testid="apply-count">{t('apply.count', { n })} · {t('apply.hiring')}</Link></p> }
  if (!me) return <p><button className="btn" data-testid="apply-open" onClick={() => nav('/auth')}>{t('apply.button')}</button> <span className="muted">{t('apply.signIn')}</span></p>
  const cur = (apps.data ?? [])[0]
  const act = async (fn: () => Promise<unknown>, done?: string) => { setBusy(true); setMsg(''); try { await fn(); if (done) setMsg(t(done)) } catch (e) { setMsg(t(errorKey(e))) } finally { setBusy(false) } }
  return (
    <div className="card" data-testid="apply-box">
      {cur && cur.status !== 'withdrawn' ? <p><Status a={cur} /> {(cur.status === 'submitted' || cur.status === 'viewed') && <button className="btn btn--ghost" disabled={busy} data-testid="apply-withdraw" onClick={() => void act(() => repo.setApplicationStatus(cur.id, 'withdrawn'))}>{t('apply.withdraw')}</button>} <Link to={`/${basePath}/applied`}>{t('apply.mine')}</Link></p>
        : !open ? <button className="btn" data-testid="apply-open" disabled={isExpired(listing)} onClick={() => setOpen(true)}>{t('apply.button')}</button>
        : <>
          <label>{t('apply.note')}<textarea data-testid="apply-message" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="row"><button className="btn" disabled={busy} data-testid="apply-send" onClick={() => void act(async () => { await repo.apply(listing.id, text); setOpen(false); setText('') }, 'apply.done')}>{t('apply.send')}</button><button className="btn btn--ghost" onClick={() => setOpen(false)}>{t('apply.cancel')}</button></div>
        </>}
      {msg && <p className="muted" data-testid="apply-msg">{msg}</p>}
    </div>
  )
}

/** 지원 현황(지원자): 내가 낸 지원과 상태, 취소·대화. */
export function AppliedPage({ basePath }: { basePath: string }) {
  const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate()
  const data = useAsync(async (r) => { const apps = await r.myApplications(); const ls = await Promise.all(apps.map((a) => r.listing(a.listingId).catch(() => null))); return apps.map((a, i) => ({ a, l: ls[i] })) }, [], { needsLogin: true })
  const tx = useJobTitles((data.data ?? []).flatMap(({ l }) => (l ? [l] : [])))
  return <Gate><section><h2>{t('apply.mine')}</h2>
    {(data.data ?? []).length === 0 && !data.loading && <p className="muted">{t('common.none')}</p>}
    <ul className="list">{(data.data ?? []).map(({ a, l }) => <li key={a.id} data-testid="applied">
      <span>{l ? <Link to={`/${basePath}/${l.id}`}>{tx(l.title)}</Link> : t('apply.noListing')} <small className="muted">{day(a.createdAt, language)}</small><br /><Status a={a} /></span>
      <span>{(a.status === 'submitted' || a.status === 'viewed') && <button className="btn btn--ghost" onClick={() => void repo.setApplicationStatus(a.id, 'withdrawn')}>{t('apply.withdraw')}</button>}
        <button className="btn btn--ghost" onClick={() => void openChat(repo, nav, a.ownerId, 'job', listingRef(a.listingId))}>{t('apply.chat')}</button></span>
    </li>)}</ul></section></Gate>
}

/** 채용 관리(작성자): 내 공고별 지원자, 확인·합격·불합격·대화, 게시 기간 연장. 화면을 열면 새 지원은 '작성자 확인'이 된다. */
export function HiringPage({ basePath, kinds }: { basePath: string; kinds: string[] }) {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const [msg, setMsg] = useState('')
  const data = useAsync(async (r) => {
    if (!me) return { ls: [] as Listing[], apps: [] as Application[], people: new Map<string, Awaited<ReturnType<typeof r.member>>>() }
    const [ls, apps] = await Promise.all([r.listings({ ownerId: me.id, kinds }), r.receivedApplications()])
    const ids = [...new Set(apps.map((a) => a.applicantId))]; const ms = await Promise.all(ids.map((id) => r.member(id).catch(() => null)))
    return { ls, apps, people: new Map(ids.map((id, i) => [id, ms[i]])) }
  }, [me?.id, kinds.join()], { needsLogin: true })
  const fresh = (data.data?.apps ?? []).filter((a) => a.status === 'submitted').map((a) => a.id).join()
  useEffect(() => { if (fresh) for (const id of fresh.split(',')) void repo.setApplicationStatus(id, 'viewed').catch(() => undefined) }, [fresh, repo])
  const act = (fn: () => Promise<unknown>, done?: string) => { setMsg(''); fn().then(() => done && setMsg(t(done)), (e) => setMsg(t(errorKey(e)))) }
  const d = data.data
  return <Gate><section><h2>{t('apply.hiring')}</h2>
    {msg && <p className="muted" data-testid="hiring-msg">{msg}</p>}
    {d && d.ls.length === 0 && !data.loading && <p className="muted">{t('common.none')}</p>}
    {(d?.ls ?? []).map((l) => { const apps = d!.apps.filter((a) => a.listingId === l.id && a.status !== 'withdrawn'); return (
      <div className="card hr-card" key={l.id} data-testid="hiring-listing">
        <h3><Link to={`/${basePath}/${l.id}`}>{l.title}</Link> <small className="muted">{t('apply.count', { n: apps.length })}</small></h3>
        <ExpiryLine listing={l} mine testid="hiring-expiry" onDone={setMsg} />
        <ul className="list">{apps.map((a) => { const p = d!.people.get(a.applicantId); return <li key={a.id} data-testid="applicant">
          <span><b>{p?.nickname ?? '—'}</b> {p?.seeker && <small className="muted">{[p.seeker.headline, p.seeker.visa].filter(Boolean).join(' · ')}</small>} <Status a={a} /><br /><small style={{ whiteSpace: 'pre-wrap' }}>{a.message || t('apply.noMessage')}</small></span>
          <span>{a.status !== 'accepted' && <button className="btn" data-testid="applicant-accept" onClick={() => act(() => repo.setApplicationStatus(a.id, 'accepted'))}>{t('apply.accept')}</button>}
            {a.status !== 'rejected' && <button className="btn btn--ghost" data-testid="applicant-reject" onClick={() => act(() => repo.setApplicationStatus(a.id, 'rejected'))}>{t('apply.reject')}</button>}
            <button className="btn btn--ghost" onClick={() => act(() => openChat(repo, nav, a.applicantId, 'job', listingRef(l.id)))}>{t('apply.chat')}</button></span>
        </li> })}</ul>
      </div>) })}
  </section></Gate>
}
