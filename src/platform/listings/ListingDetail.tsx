import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useKindDef } from '../blocks'
import { useFavorites } from './useFavorites'
import { listingRef } from './ref'
import { directionsUrl, requestPosition, validCoord, type Coord } from '../geo/geo'
import { lazyRetry } from '../ui/lazyRetry'
import { JobPhotoView } from './JobPhotoView'
import { useListTexts } from './useListTexts'
import { companyOf, descBlocks, jobCategory, jobFacts, phoneOf, isPartTime, translatedFacts, workTime } from './jobInfo'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { WageText, useRates, samePay } from './WageText'
import { WAGE_KEYS } from './wage'
import { ApplyBox, ExpiryLine } from './Applications'
import { EligTags } from './EligTags'
import './jobMessages'

const ListingMap = lazyRetry(() => import('../geo/ListingMap'))
/** 길찾기: 현재 위치를 출발지로 Google 지도를 연다. 위치를 못 받으면 도착지만(새 창은 누른 순간 열어 둬야 막히지 않는다). */
function openDirections(to: Coord) {
  const w = window.open('about:blank', '_blank'); const go = (u: string) => { if (w) w.location.href = u; else window.location.href = u }
  requestPosition(navigator.geolocation, (from) => go(directionsUrl(to, from)), () => go(directionsUrl(to)))
}

/** 등록물 상세: 대화하기·관심·신고. 일자리·생활이 같은 화면을 쓴다. */
export default function ListingDetail({ basePath, variant }: { basePath: string; variant?: 'job' }) {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const kindOf = useKindDef(); const fav = useFavorites()
  const [msg, setMsg] = useState(''); const rates = useRates()
  // 목록의 '지원하기'(?apply=1)로 들어오면 지원 칸으로 내려가 바로 연다(알바몬처럼 목록에서 지원 시작).
  const [sp] = useSearchParams(); const wantApply = sp.get('apply') === '1'; const scrolled = useRef(false)
  const toApply = (el: HTMLDivElement | null) => { if (el && wantApply && !scrolled.current) { scrolled.current = true; el.scrollIntoView({ block: 'center' }) } }
  const [tr, setTr] = useState<{ title: string; desc: string } | null>(null); const [showTr, setShowTr] = useState(false); const [trBusy, setTrBusy] = useState(false)
  const l = useAsync((r) => r.listing(id), [id]); const owner = useAsync(async (r) => (l.data ? r.member(l.data.ownerId) : null), [l.data?.ownerId], { needsLogin: true }) // 회원 정보는 로그인한 사람만 읽을 수 있다(비회원이면 묻지 않음 — '권한이 없습니다' 알림 방지)
  const tx = useListTexts(l.data ? [l.data] : [], language) // 요약 칸 지역을 목록과 같은 번역으로
  // 번역(대표 2026-12-18 '베트남어가 메인'): 내 표시 언어가 한국어가 아니고 글이 한국어면 상세를 열 때 자동으로 번역해 보여 준다(버튼 없이).
  // 같은 글은 서버가 한 번만 번역해 저장하고 다시 쓴다(월 AI 예산 안 — 넘으면 원문 + 안내). '원문 보기'로 돌아갈 수 있다.
  const runTranslate = async (lid: string) => {
    if (!repo.translateListing) { setMsg(t('common.translateOff')); return }
    setTrBusy(true); setMsg('')
    try { setTr(await repo.translateListing(lid, language)); setShowTr(true) }
    catch (e) { const m = String((e as Error)?.message ?? ''); setMsg(t(m.endsWith('budget_exhausted') ? 'common.translatePaused' : (e as { code?: string })?.code === 'unsupported' ? 'common.translateOff' : errorKey(e))) } finally { setTrBusy(false) }
  }
  useEffect(() => {
    setTr(null); setShowTr(false); const d = l.data
    if (d && language !== 'ko' && repo.translateListing && /[가-힣]/.test(`${d.title}\n${d.desc}`)) void runTranslate(d.id)
  }, [l.data?.id, language]) // eslint-disable-line react-hooks/exhaustive-deps
  if (l.loading) return <p className="muted">{t('common.loading')}</p>
  if (!l.data) return <p className="muted" data-testid="not-found">{t('common.notFound')}</p>
  const x = l.data; const kind = kindOf(x.kind); const mine = me?.id === x.ownerId
  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setMsg(t(errorKey(e))))
  // 제목·설명 번역: 내 표시 언어로. 같은 글의 번역은 서버가 저장해 두고 다시 쓴다(AI 반복 호출 없음).
  const translate = async () => { if (showTr) { setShowTr(false); return } if (tr) { setShowTr(true); return } await runTranslate(x.id) }
  const title = showTr && tr ? tr.title : x.title; const desc = showTr && tr ? tr.desc : x.desc
  const at = (k: string) => String(x.attrs[k] ?? '')
  const fieldText = (key: string) => { const f = kind?.fields?.find((y) => y.key === key); const v = at(key); return !f || !v ? '' : f.type === 'select' ? t(`${f.labelKey}.${v}`) : v }
  if (variant === 'job') {
    // 일자리 상세(알바몬 구성): 머리(직무·마감 표시, 제목, 회사, 급여, 채용 대상) → 요약 4칸 → 섹션 탭 →
    // 근무조건 → 모집조건 → 근무지역(지도·내 위치 길찾기) → 상세요강(표·소제목·목록) / PC 오른쪽 연락 상자, 폰 아래 고정 버튼.
    // 값이 없는 줄은 빼고 지어내지 않는다(요약 칸은 '—').
    const f0 = jobFacts(x.desc); const f = showTr && tr ? { ...f0, ...translatedFacts(x.desc, tr.desc) } : f0 // 번역을 보는 중이면 표의 값도 번역(줄이 맞을 때만, 아니면 원문)
    const cat = jobCategory(x); const company = companyOf(x) || f0['회사명'] || ''; const phone = phoneOf(x)
    const row = (label: string, v: React.ReactNode, testid = 'detail-attr') => (v === '' || v == null ? null : <div className="jd-row" data-testid={testid} key={label}><dt>{label}</dt><dd>{v}</dd></div>)
    const pt = validCoord(x.lat, x.lng) ? { lat: x.lat as number, lng: x.lng as number } : null
    const hours = fieldText('hours') || workTime(x.desc); const part = isPartTime(x)
    const days = x.expiresAt ? Math.ceil((x.expiresAt - Date.now()) / 86400000) : null
    const dday = days !== null ? (days < 0 ? '' : days === 0 ? 'D-day' : `D-${days}`) : x.alwaysOpen ? t('expiry.always') : ''
    const area = (x.city && tx(x.city) !== x.city ? tx(x.city) : x.address.match(/^\S+\s+\S+/)?.[0] ?? x.city) || '—'
    const sum = [['💰', t('jobd.pay'), samePay(x.price) || '—'], ['📍', t('jobd.area'), area], ['📅', t('jobd.days'), f['근무형태'] || '—'], ['⏰', t('jobs.hours'), hours.split('\n')[0] || '—']]
    const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const contact = (
      <>
        {phone && !mine && <a className="btn jd-call" data-testid="detail-call" href={`tel:${phone}`}>📞 {t('jobd.call')}</a>}
        {mine ? <span className="muted">{t('detail.mine')}</span> : <button className={`btn${phone ? ' btn--ghost' : ''}`} data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, kind?.chatKind ?? 'trade', listingRef(x.id)))}>💬 {t('detail.chat')}</button>}
        <button className="btn btn--ghost jd-sq" data-testid="detail-fav" aria-label="favorite" onClick={() => act(() => fav.toggle(x.id))}>{fav.has(x.id) ? '♥' : '♡'}</button>
      </>
    )
    return (
      <section className="jd" data-testid="listing-detail">
        <Link className="jd-back" to={`/${basePath}`}>← {t('common.back')}</Link>
        <div className="jd-head">
          <div className="jd-img"><JobPhotoView l={x} testid="detail-photo" /></div>
          <div className="jd-chips"><span className="jd-chip">{t(`jobcat.${cat.id}`)}</span>{part && <span className="jd-chip jd-chip--part" data-testid="detail-part">{t('jobd.part')}</span>}{dday && <span className="jd-chip jd-chip--dday" data-testid="detail-dday">{dday}</span>}</div>
          <h2 data-testid="detail-title">{title}</h2>
          {company && <p className="jd-co" data-testid="detail-company">{company}</p>}
          <p className="jd-pay" data-testid="detail-wage"><WageText l={x} rates={rates} detail text={x.price} fallback={x.price} /></p>
          <EligTags l={x} visa={!kind?.fields?.some((y) => y.key === 'visa')} testid="detail-elig" />
          <ul className="jd-sum" data-testid="detail-summary">{sum.map(([i, k, v]) => <li key={k}><i aria-hidden="true">{i}</i><small>{k}</small><b>{v}</b></li>)}</ul>
        </div>
        <nav className="jd-tabs" aria-label={t('jobd.desc')}>
          {(['cond', 'recruit', 'place', 'desc'] as const).map((k) => <button type="button" key={k} onClick={() => go(`jd-${k}`)}>{t(`jobd.${k}`)}</button>)}
        </nav>
        <div className="jd-grid">
          <div className="jd-main">
            <h3 className="jd-h" id="jd-cond">{t('jobd.cond')}</h3>
            <dl className="jd-box jd-kv">
              {row(t('jobd.pay'), x.price || f['임금'] || '')}
              {row(t('jobd.days'), f['근무형태'] ?? '')}
              {row(t('jobs.hours'), hours)}
              {row(t('jobd.employ'), f['고용형태'] ?? '')}
              {row(t('jobd.job'), f['모집 직종'] ?? '')}
              {row(t('jobd.insurance'), f['사회보험'] ?? '')}
              {row(t('jobs.dorm'), fieldText('dorm'))}
            </dl>
            <h3 className="jd-h" id="jd-recruit">{t('jobd.recruit')}</h3>
            <dl className="jd-box jd-kv">
              {row(t('jobd.deadline'), kind?.apply ? <ExpiryLine listing={x} mine={mine} testid="detail-expiry" onDone={setMsg} bare /> : '', 'detail-deadline')}
              {row(t('jobd.count'), f['모집 인원'] ?? '')}
              {row(t('jobs.visa'), fieldText('visa'))}
              {row(t('jobs.korean'), fieldText('korean'))}
              {row(t('jobd.prefer'), f['우대조건'] ?? '')}
              {row(t('jobd.process'), f['전형방법'] ?? '')}
            </dl>
            <h3 className="jd-h" id="jd-place">{t('jobd.place')}</h3>
            <div className="jd-box">
              {x.address && <p className="jd-addr" data-testid="detail-address">📍 {x.address}</p>}
              {x.address && f['근무지'] && f['근무지'] !== f0['근무지'] && <p className="jd-addr-tr muted" data-testid="detail-address-tr">{f['근무지']}</p>}
              {pt && <>
                <React.Suspense fallback={<div className="lb-map" />}><ListingMap items={[x]} center={pt} testid="detail-map" /></React.Suspense>
                <button type="button" className="btn jd-dir" data-testid="detail-directions" onClick={() => openDirections(pt)}>🧭 {t('jobd.directions')}</button>
              </>}
              {!pt && <p className="muted">{t('jobd.noPin')}</p>}
            </div>
            <h3 className="jd-h" id="jd-desc">{t('jobd.desc')}</h3>
            <div className="jd-box jd-doc" data-testid="detail-desc">
              {descBlocks(desc, title).map((b, i) => b.type === 'kv'
                ? <dl key={i} className="jd-kv jd-doc-kv">{b.rows.map(([k, v], j) => <div className="jd-row" key={j}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                : b.type === 'group'
                  ? <div key={i} className="jd-doc-group"><h4>{b.title}</h4><ul>{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul></div>
                  : <p key={i} className="jd-doc-text">{b.lines.join('\n')}</p>)}
              <button className="link" data-testid="detail-translate" disabled={trBusy} onClick={() => void translate()}>{showTr ? t('listing.original') : t('listing.translate')}</button>
            </div>
            {kind?.apply && <div id="jd-apply" ref={toApply}><ApplyBox listing={x} basePath={basePath} autoOpen={wantApply} /></div>}
            {!mine && <p className="jd-report"><button className="link" onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) act(async () => { await repo.report('listing', x.id, r); setMsg(t('common.reported')) }) }}>{t('common.report')}</button></p>}
            {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
          </div>
          <aside className="jd-aside">
            {company && <b className="jd-aside-co">{company}</b>}
            {owner.data?.nickname && <small className="muted">{owner.data.nickname}</small>}
            <div className="jd-actions">{contact}</div>
          </aside>
        </div>
      </section>
    )
  }
  return (
    <section data-testid="listing-detail">
      <Link to={`/${basePath}`}>← {t('common.back')}</Link>
      {x.imageUrl && <img className="hero" src={x.imageUrl} alt="" />}
      <h2 data-testid="detail-title">{title}</h2>
      <p className="muted">{t(kind?.labelKey ?? x.kind)} · {x.city}{x.price ? ` · ${x.price}` : ''}</p>
      <p><EligTags l={x} visa={!kind?.fields?.some((f) => f.key === 'visa')} testid="detail-elig" /></p>
      {kind?.fields?.some((f) => f.key === 'wage') && <p data-testid="detail-wage"><WageText l={x} rates={rates} detail text={x.price} /></p>}
      {kind?.fields?.filter((f) => !WAGE_KEYS.includes(f.key)).map((f) => (x.attrs[f.key] ?? '') !== '' && <p key={f.key} data-testid="detail-attr"><b>{t(f.labelKey)}</b> {f.type === 'select' ? t(`${f.labelKey}.${String(x.attrs[f.key])}`) : String(x.attrs[f.key])}</p>)}
      {x.address && <p data-testid="detail-address">📍 {x.address}</p>}
      {validCoord(x.lat, x.lng) && <>
        <React.Suspense fallback={<div className="lb-map" />}><ListingMap items={[x]} center={{ lat: x.lat as number, lng: x.lng as number }} testid="detail-map" /></React.Suspense>
        <p><button type="button" className="link" data-testid="detail-directions" onClick={() => openDirections({ lat: x.lat as number, lng: x.lng as number })}>🧭 {t('geo.directions')}</button></p>
      </>}
      <p style={{ whiteSpace: 'pre-wrap' }} data-testid="detail-desc">{desc}</p>
      <p><button className="link" data-testid="detail-translate" disabled={trBusy} onClick={() => void translate()}>{showTr ? t('listing.original') : t('listing.translate')}</button></p>
      {kind?.apply && <ExpiryLine listing={x} mine={mine} testid="detail-expiry" onDone={setMsg} />}
      {kind?.apply && <ApplyBox listing={x} basePath={basePath} />}
      <p className="muted">{owner.data?.nickname}</p>
      <div className="row">
        {mine ? <span className="muted">{t('detail.mine')}</span> : <button data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, kind?.chatKind ?? 'trade', listingRef(x.id)))}>💬 {t('detail.chat')}</button>}
        <button data-testid="detail-fav" onClick={() => act(() => fav.toggle(x.id))}>{fav.has(x.id) ? '♥' : '♡'}</button>
        {!mine && <button onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) act(async () => { await repo.report('listing', x.id, r); setMsg(t('common.reported')) }) }}>{t('common.report')}</button>}
      </div>
      {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
    </section>
  )
}
