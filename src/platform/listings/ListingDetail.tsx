import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useKindDef, useListingImage } from '../blocks'
import { useFavorites } from './useFavorites'
import { listingRef } from './ref'
import { directionsUrl, validCoord } from '../geo/geo'
import SpotMap from '../geo/SpotMap'
import { factTitle, factsOf, hoursLines, kindName, koreanText, noteLines, periodText, spotOf, workDaysText } from './factsView'
import { krText } from './krTerms'
import { needsTranslation } from './jobWords.mjs'
import { useJobTitles } from './useJobTitles'
import { placeText } from './placeName'
import { companyOf, descBlocks, descRest, jobCategory, jobFacts, mobileOf, phoneOf, isPartTime, smsLink, translatedFacts, workTime } from './jobInfo'
import ContactButtons from './ContactButtons'
import RoomAsk from './RoomAsk'
import { contactsOf, facebookOf } from './contacts'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { WageText, useRates, samePay } from './WageText'
import { WAGE_KEYS } from './wage'
import { ApplyBox, ExpiryLine } from './Applications'
import { EligTags } from './EligTags'
import { floorText, photosOf, roomPay, roomVnd, wonText } from './roomInfo'
import { useIsPc } from '../ui/useIsPc'
import { pcText } from '../ui/pcText'
import './jobMessages'

/** 등록물 상세: 대화하기·관심·신고. 일자리·생활이 같은 화면을 쓴다. */
export default function ListingDetail({ basePath, variant }: { basePath: string; variant?: 'job' }) {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const kindOf = useKindDef(); const imageOf = useListingImage(); const fav = useFavorites()
  const [msg, setMsg] = useState(''); const [applyOpen, setApplyOpen] = useState(false); const rates = useRates(); const pc = useIsPc(); const [shot, setShot] = useState(0)
  // 목록의 '지원하기'(?apply=1)로 들어오면 지원 칸으로 내려가 바로 연다(알바몬처럼 목록에서 지원 시작).
  const [sp] = useSearchParams(); const wantApply = sp.get('apply') === '1'; const scrolled = useRef(false)
  const toApply = (el: HTMLDivElement | null) => { if (el && wantApply && !scrolled.current) { scrolled.current = true; el.scrollIntoView({ block: 'center' }) } }
  const [tr, setTr] = useState<{ title: string; desc: string } | null>(null); const [showTr, setShowTr] = useState(false); const [trBusy, setTrBusy] = useState(false)
  const l = useAsync((r) => r.listing(id), [id]); const owner = useAsync(async (r) => (l.data ? r.member(l.data.ownerId) : null), [l.data?.ownerId], { needsLogin: true }) // 회원 정보는 로그인한 사람만 읽을 수 있다(비회원이면 묻지 않음 — '권한이 없습니다' 알림 방지)
  const words = useJobTitles(l.data && l.data.kind !== 'job' ? [l.data] : []) // 물건 상태·분류처럼 사람이 적은 칸
  const turn = useRef(0) // 번역을 기다리는 사이 공고·언어가 바뀌면 늦게 온 결과를 버린다
  const runTranslate = async (lid: string) => {
    if (!repo.translateListing) { setMsg(t('common.translateOff')); return }
    const my = ++turn.current; setTrBusy(true); setMsg('')
    try { const r = await repo.translateListing(lid, language); if (my === turn.current) { setTr(r); setShowTr(true) } }
    catch (e) { if (my !== turn.current) return; const m = String((e as Error)?.message ?? ''); setMsg(t(m.endsWith('budget_exhausted') ? 'common.translatePaused' : (e as { code?: string })?.code === 'unsupported' ? 'common.translateOff' : errorKey(e))) } finally { if (my === turn.current) setTrBusy(false) }
  }
  // 상세는 열 때 제목·내용을 내 표시 언어로 자동 번역한다(대표 2026-12-21, 방·중고·상점과 한국어 화면은 2026-12-26). 같은 글은 저장된 번역을 다시 쓰고, 월 예산을 넘거나 실패하면 원문을 그대로 보인다.
  useEffect(() => {
    turn.current++; setTr(null); setShowTr(false); setTrBusy(false); const d = l.data
    // 커뮤니티 일자리는 원문이 베트남어라 베트남어 화면은 그대로, 다른 언어 화면만 번역한다
    if (d && repo.translateListing && (factsOf(d) ? language !== 'vi' : needsTranslation(d.title, language) || needsTranslation(d.desc, language))) void runTranslate(d.id)
  }, [l.data?.id, language]) // eslint-disable-line react-hooks/exhaustive-deps
  if (l.loading) return <p className="muted">{t('common.loading')}</p>
  if (!l.data) return <p className="muted" data-testid="not-found">{t('common.notFound')}</p>
  const x = l.data; const kind = kindOf(x.kind); const mine = me?.id === x.ownerId; const collected = 'source' in x.attrs
  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setMsg(t(errorKey(e))))
  // 제목·설명 번역: 내 표시 언어로. 같은 글의 번역은 서버가 저장해 두고 다시 쓴다(AI 반복 호출 없음).
  const translate = async () => { if (showTr) { setShowTr(false); return } if (tr) { setShowTr(true); return } await runTranslate(x.id) }
  const title = factTitle(x.title, language) ?? (showTr && tr ? tr.title : x.title); const desc = showTr && tr ? tr.desc : x.desc
  const at = (k: string) => String(x.attrs[k] ?? '')
  const fieldText = (key: string) => { const f = kind?.fields?.find((y) => y.key === key); const v = at(key); return !f || !v ? '' : f.type === 'select' ? t(`${f.labelKey}.${v}`) : showTr ? words(v) : v }
  // PC(대표 2026-12-26 시안): 급여·가격과 신고는 오른쪽 연락 상자 안, 돌아가는 곳은 보던 목록
  const px = pcText(language); const listKey = variant === 'job' ? 'jobs' : x.kind === 'room' || x.kind === 'used' || x.kind === 'shop' ? x.kind : ''
  const back = <Link className="jd-back" to={pc && variant !== 'job' ? `/${basePath}?kind=${x.kind}` : `/${basePath}`}>← {pc && listKey ? px('listOf').replace('%', px(listKey)) : t('common.back')}</Link>
  const report = !mine && <p className="jd-report"><button className="link" onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) act(async () => { await repo.report('listing', x.id, r); setMsg(t('common.reported')) }) }}>{t('common.report')}</button></p>
  if (variant === 'job') {
    // 일자리 상세(알바몬 구성): 머리(직무·마감 표시, 제목, 회사, 급여, 채용 대상) → 요약 4칸 → 섹션 탭 →
    // 근무조건 → 모집조건 → 근무지역(지도·내 위치 길찾기) → 상세요강(표·소제목·목록) / PC 오른쪽 연락 상자, 폰 아래 고정 버튼.
    // 값이 없는 줄은 빼고 지어내지 않는다(요약 칸은 '—').
    const f0 = jobFacts(x.desc); const f = showTr && tr ? { ...f0, ...translatedFacts(x.desc, tr.desc) } : f0 // 번역을 보는 중이면 표의 값도 번역(줄이 맞을 때만, 아니면 원문)
    const cat = jobCategory(x); const company = companyOf(x) || f0['회사명'] || ''; const phone = phoneOf(x); const mobile = mobileOf(phone); const { zalo, kakao } = contactsOf(x, mobile); const facebook = phone ? '' : facebookOf(x)
    const kr = (v: string) => krText(v, language) // 공고에 늘 같은 글자로 나오는 말은 화면 언어로
    const row = (label: string, v: React.ReactNode, testid = 'detail-attr') => (v === '' || v == null ? null : <div className="jd-row" data-testid={testid} key={label}><dt>{label}</dt><dd>{typeof v === 'string' ? kr(v) : v}</dd></div>)
    const pt = validCoord(x.lat, x.lng) ? { lat: x.lat as number, lng: x.lng as number } : null
    const hours = fieldText('hours') || workTime(x.desc); const part = isPartTime(x)
    const days = x.expiresAt ? Math.ceil((x.expiresAt - Date.now()) / 86400000) : null
    const dday = days !== null ? (days < 0 ? '' : days === 0 ? 'D-day' : `D-${days}`) : x.alwaysOpen ? t('expiry.always') : ''
    const area = placeText(x.address.match(/^\S+\s+\S+/)?.[0] ?? '', language) || kr(x.city)
    // 요약 칸: 원문에 있는 값만(빈 칸을 '—'로 두지 않음)
    const sum = [[t('jobd.pay'), kr(samePay(x.price))], [t('jobd.area'), area], [t('jobd.days'), kr(f['근무형태'] ?? '')], [t('jobs.hours'), hours.split('\n')[0]]].filter(([, v]) => v)
    // 상세요강: 위 칸에 이미 나온 줄은 빼고 담당 업무 등 나머지만
    const rest = descRest(x.desc, ['임금', '근무형태', '고용형태', '모집 직종', '사회보험', '모집 인원', '우대조건', '전형방법', '접수 마감일', ...(company ? ['회사명'] : []), ...(x.address ? ['근무지'] : []), ...(phone ? ['채용 담당자 전화번호'] : [])], showTr && tr ? tr.desc : undefined, x.title)
    // 근무조건: 급여도 화면 언어로(대표 2026-12-24 — 베트남어 화면에 한국어가 보이지 않게). 적힌 값이 하나도 없으면 묶음과 탭을 보이지 않는다
    const cond = [row(t('jobd.pay'), x.price ? samePay(x.price) : f['임금'] ?? ''),
      row(t('jobd.days'), f['근무형태'] ?? ''),
      row(t('jobs.hours'), hours),
      row(t('jobd.employ'), f['고용형태'] ?? fieldText('employ')),
      row(t('jobd.job'), f['모집 직종'] ?? ''),
      row(t('jobd.insurance'), f['사회보험'] ?? ''),
      row(t('jobs.dorm'), fieldText('dorm'))].filter(Boolean)
    // 커뮤니티 일자리(정해진 칸): 글마다 같은 칸·같은 순서, 글에 없는 값은 '미기재'(대표 2026-12-23 시안)
    const fx = factsOf(x); const tt = t as (k: string, v?: Record<string, string | number>) => string; const none = <span className="muted">{tt('fact.none')}</span>; const spot = fx ? spotOf(x, language, tt) : null
    const fact = (label: string, v: string) => <div className="jd-row" data-testid="detail-attr" key={label}><dt>{label}</dt><dd>{v || none}</dd></div>
    const fxHours = fx ? hoursLines(fx, language, tt) : []; const notes = fx ? noteLines(fx, x.desc, showTr && tr ? tr.desc : undefined) : []
    if (fx) {
      const pay = [kr(x.price), fx.pay?.tax ? tt('fact.tax') : ''].filter(Boolean).join(' · ')
      sum.splice(0, sum.length, ...[[t('jobd.days'), workDaysText(fx, language, tt)], [t('jobs.hours'), fxHours.join(' / ')], [t('jobd.area'), [kr(x.city), spot!.type === 'none' ? placeText(x.address, language) : spot!.text].filter(Boolean).join(' · ')], [t('jobs.korean'), koreanText(fx, tt)]].map(([k, v]) => [k, v || tt('fact.none')]))
      cond.splice(0, cond.length, fact(t('jobd.pay'), pay), fact(t('jobd.days'), workDaysText(fx, language, tt)), fact(t('jobs.hours'), fxHours.join('\n')), fact(tt('fact.period'), periodText(fx, language, tt)))
    }
    const payLine = <p className="jd-pay" data-testid="detail-wage"><WageText l={x} rates={rates} detail text={x.price} fallback={x.price || t('wage.none')} /></p>
    const canApply = !!kind?.apply && !mine && !collected && !(x.expiresAt && x.expiresAt <= Date.now()) // 직접 등록 글만 간편 지원
    const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const contact = (
      <>
        {/* 수집 공고: 등록자는 운영자 계정이라 '내 글'·대화하기(운영자에게 감)를 보이지 않고 공고 연락처만 */}
        {/* 연락 순서(대표 2026-12-20): Zalo·카톡(ContactButtons) → 문자(휴대폰만, 한국어 문장 미리 채움) → 전화. 첫 버튼만 강조 */}
        {(!mine || collected) && mobile && <a className={`btn${zalo || kakao ? ' btn--ghost' : ' jd-call'}`} data-testid="detail-sms" href={smsLink(mobile, x.title)}>{t('jobd.sms')}</a>}
        {phone && (!mine || collected) && <a className={`btn${zalo || kakao || mobile ? ' btn--ghost' : ' jd-call'}`} data-testid="detail-call" href={`tel:${phone}`}>{fx ? tt('fact.call') : <>{t('jobd.call')} {phone}</>}</a>}
        {canApply && <button className="btn jd-call" data-testid="detail-apply" onClick={() => { setApplyOpen(true); go('jd-apply') }}>{t('jobd.apply')}</button>}
        {collected ? null : mine ? <span className="muted">{t('detail.mine')}</span> : <button className={`btn${phone || canApply ? ' btn--ghost' : ''}`} data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, kind?.chatKind ?? 'trade', listingRef(x.id)))}>{t('detail.chat')}</button>}
        <button className="btn btn--ghost jd-sq" data-testid="detail-fav" aria-label={t('nav.favorites')} onClick={() => act(() => fav.toggle(x.id))}>{fav.has(x.id) ? '♥' : '♡'}<span className="jd-sq-t"> {t('nav.favorites')}</span></button>
      </>
    )
    return (
      <section className="jd" data-testid="listing-detail">
        {back}
        <div className="jd-head">
          <div className="jd-img">{imageOf(x) ? <img src={imageOf(x)!} alt="" data-testid="detail-photo" /> : <span className="jd-cat">{fx ? kindName(fx.kind, language) : t(`jobcat.${cat.id}`)}</span>}</div>
          <div className="jd-chips"><span className="jd-chip">{t(`jobcat.${cat.id}`)}</span>{part && <span className="jd-chip jd-chip--part" data-testid="detail-part">{t('jobd.part')}</span>}{dday && <span className="jd-chip jd-chip--dday" data-testid="detail-dday">{dday}</span>}</div>
          <h2 data-testid="detail-title">{title}</h2>
          {(company || fx) && <p className="jd-co" data-testid="detail-company">{fx?.shop || company || tt('fact.noShop')}</p>}
          {!pc && payLine}
          <EligTags l={x} visa={!kind?.fields?.some((y) => y.key === 'visa')} testid="detail-elig" />
          <ul className="jd-sum" data-testid="detail-summary">{sum.map(([k, v]) => <li key={k}><small>{k}</small><b>{v}</b></li>)}</ul>
        </div>
        <nav className="jd-tabs" aria-label={t('jobd.desc')}>
          {(['cond', 'recruit', 'place', 'desc'] as const).filter((k) => k !== 'cond' || cond.length > 0).map((k) => <button type="button" key={k} onClick={() => go(`jd-${k}`)}>{t(`jobd.${k}`)}</button>)}
        </nav>
        <div className="jd-grid">
          <div className="jd-main">
            {cond.length > 0 && <><h3 className="jd-h" id="jd-cond">{t('jobd.cond')}</h3>
            <dl className="jd-box jd-kv">{cond}</dl></>}
            <h3 className="jd-h" id="jd-recruit">{t('jobd.recruit')}</h3>
            <dl className="jd-box jd-kv">
              {row(t('jobd.deadline'), kind?.apply ? <ExpiryLine listing={x} mine={false} testid="detail-expiry" onDone={setMsg} bare /> : '', 'detail-deadline')}
              {fx ? <>{fact(t('jobd.count'), fx.count ? tt('fact.people', { n: fx.count }) : '')}{fact(tt('fact.gender'), fx.gender ? tt(`fact.gender.${fx.gender}`) : '')}{fact(t('jobs.korean'), koreanText(fx, tt))}{fact(tt('fact.exp'), fx.exp ? tt(`fact.exp.${fx.exp}`) : '')}{fact(t('jobs.visa'), fieldText('visa'))}</> : <>
              {row(t('jobd.count'), f['모집 인원'] ?? '')}
              {row(t('jobs.visa'), fieldText('visa'))}
              {row(t('jobs.korean'), fieldText('korean'))}</>}
              {row(t('jobd.prefer'), f['우대조건'] ?? '')}
              {row(t('jobd.process'), f['전형방법'] ?? '')}
            </dl>
            <h3 className="jd-h" id="jd-place">{t('jobd.place')}</h3>
            <div className="jd-box">
              {(x.address || spot) && <p className="jd-addr" data-testid="detail-address">{spot ? spot.text : placeText(x.address, language)}</p>}
              {pt && spot?.type === 'near' && <p className="jd-near" data-testid="detail-near">{tt('fact.nearNote')}</p>}
              {pt && <>
                <SpotMap c={pt} title={x.address || x.title} near={spot?.type === 'near' ? spot.text : undefined} />
                <a className="btn jd-dir" data-testid="detail-directions" href={directionsUrl(pt)} target="_blank" rel="noopener noreferrer">{spot?.type === 'near' ? tt('fact.toStation') : t('jobd.directions')}</a>
              </>}
              {!pt && <p className="muted">{t('jobd.noPin')}</p>}
            </div>
            <h3 className="jd-h" id="jd-desc">{t('jobd.desc')}</h3>
            <div className="jd-box jd-doc" data-testid="detail-desc">
              {fx && notes.length > 0 && <ul className="jd-notes" data-testid="detail-notes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
              {fx?.contactBy && <p className="jd-doc-text">{tt('fact.contactBy')}: {tt(`fact.contactBy.${fx.contactBy}`)}</p>}
              {fx ? <details className="jd-raw" open={!notes.length || undefined}><summary data-testid="detail-original">{tt('fact.original')}</summary><p className="jd-doc-text">{x.desc}</p></details> : descBlocks(rest, title).map((b, i) => b.type === 'kv'
                ? <dl key={i} className="jd-kv jd-doc-kv">{b.rows.map(([k, v], j) => <div className="jd-row" key={j}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                : b.type === 'group'
                  ? <div key={i} className="jd-doc-group"><h4>{b.title}</h4><ul>{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul></div>
                  : <p key={i} className="jd-doc-text">{b.lines.join('\n')}</p>)}
              {!fx && <button className="link" data-testid="detail-translate" disabled={trBusy} onClick={() => void translate()}>{showTr ? t('listing.original') : t('listing.translate')}</button>}
            </div>
            {kind?.apply && <div id="jd-apply" ref={toApply}><ApplyBox key={String(applyOpen)} listing={x} basePath={basePath} autoOpen={wantApply || applyOpen} /></div>}
            {/* 모집 마감 관리(작성자만): 모집조건 칸 안이 아니라 따로 — 대표 2026-12-20 "구성이 뭐 이래" */}
            {mine && kind?.apply && <div className="jd-box jd-manage" data-testid="detail-manage-box"><h4>{t('jobd.manage')}</h4><ExpiryLine listing={x} mine testid="detail-manage" onDone={setMsg} /></div>}
            {!pc && report}
            {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
          </div>
          <aside className="jd-aside">
            {pc && payLine}
            {company && <b className="jd-aside-co">{company}</b>}
            {/* 수집 공고는 운영자 계정으로 등록되므로 등록자 이름을 보이지 않는다(대표 2026-12-20) */}
            {owner.data?.nickname && !collected && <small className="muted">{owner.data.nickname}</small>}
            {mine && !collected ? <div className="jd-actions">{contact}</div> : <ContactButtons zalo={zalo} kakao={kakao} facebook={facebook} other={!collected ? 'chat' : mobile ? 'sms' : phone ? 'call' : facebook ? 'fb' : ''}>{contact}</ContactButtons>}
            {pc && report}
          </aside>
        </div>
      </section>
    )
  }
  // 생활(방·중고·상점) 상세: 일자리와 같은 모양(머리 → 기본 정보 → 위치 → 설명, 폰 아래·PC 오른쪽 연락 상자). 적힌 값만 보인다
  const label = (k: string) => t(k).replace(/\s*\(.*\)/, '')
  // 숫자 칸은 이름표 괄호의 단위를 값에 붙인다(보증금(만원) 300 → 보증금 · 300 만원)
  const valueText = (f: { key: string; labelKey: string; type?: string }) => { if (x.kind === 'room' && ['deposit', 'rent', 'fee'].includes(f.key) && Number(x.attrs[f.key]) > 0) return wonText(Number(x.attrs[f.key]), language); const v = floorText(f.key, x.attrs[f.key], language) ?? fieldText(f.key); const unit = /\(([^)]*)\)/.exec(t(f.labelKey))?.[1] ?? ''; return v && f.type === 'number' && unit ? `${v}${/^[㎡만]/.test(unit) ? '' : ' '}${unit}` : v }
  const pay = x.kind === 'room' ? roomPay(x, language) : null; const priceText = pay ? pay.main : x.price; const vndText = pay ? roomVnd(x, rates, language) : ''
  const info = [[t('listing.price'), [priceText, pay?.deposit].filter(Boolean).join(' · ')], [t('common.city'), krText(x.city, language)], ...(kind?.fields ?? []).filter((f) => !WAGE_KEYS.includes(f.key)).map((f) => [label(f.labelKey), valueText(f)])].filter(([, v]) => v)
  const shots = photosOf(x); const cur = shots[Math.min(shot, shots.length - 1)] ?? imageOf(x)
  const pt = validCoord(x.lat, x.lng) ? { lat: x.lat as number, lng: x.lng as number } : null
  const near = at('near') // 역 이름만 적힌 수집 방: 핀 대신 '역 근처'
  const phone = collected ? phoneOf(x) : ''; const mobile = mobileOf(phone); const facebook = phone ? '' : facebookOf(x) // 수집한 중고 글: 적힌 번호, 없으면 글쓴이 Facebook
  const contact = (
    <>
        {mobile && <a className="btn jd-call" data-testid="detail-sms" href={`sms:${mobile}`}>{t('jobd.sms')}</a>}
        {phone && <a className={`btn${mobile ? ' btn--ghost' : ' jd-call'}`} data-testid="detail-call" href={`tel:${phone}`}>{t('jobd.call')} {phone}</a>}
        {mine && !collected ? <span className="muted">{t('detail.mine')}</span> : !collected && <button className="btn jd-call" data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, kind?.chatKind ?? 'trade', listingRef(x.id)))}>{t('detail.chat')}</button>}
        <button className="btn btn--ghost jd-sq" data-testid="detail-fav" aria-label={t('nav.favorites')} onClick={() => act(() => fav.toggle(x.id))}>{fav.has(x.id) ? '♥' : '♡'}<span className="jd-sq-t"> {t('nav.favorites')}</span></button>
    </>
  )
  const payLine = priceText && <p className="jd-pay" data-testid="detail-wage"><b>{priceText}</b>{pay?.deposit && <span className="jd-dep" data-testid="detail-deposit">{pay.deposit}</span>}{vndText && <small> ≈ {vndText}</small>}</p>
  const roomSum = x.kind === 'room' ? (kind?.fields ?? []).filter((f) => ['deposit', 'rent', 'fee', 'from'].includes(f.key)).map((f) => [label(f.labelKey), valueText(f)]).filter(([, v]) => v) : [] // PC 방 요약 칸
  // PC에서 사진이 3장 이상이면 큰 사진 하나 + 작은 사진(누르면 그 사진이 크게, 나머지는 이어서)
  const many = pc && shots.length >= 3; const turnShots = [...shots.slice(shot), ...shots.slice(0, shot)]; const side = turnShots.slice(1, shots.length >= 5 ? 5 : 3)
  const gallery = many ? <div className={`jd-mosaic jd-mosaic--${side.length}`} data-testid="detail-thumbs">
    <img className={x.kind === 'room' ? undefined : 'contain'} src={turnShots[0]} alt="" data-testid="detail-photo" />
    {side.map((u, i) => <button key={u} type="button" onClick={() => setShot((shot + i + 1) % shots.length)}><img src={u} alt="" loading="lazy" />{i === side.length - 1 && shots.length > side.length + 1 && <b>+{shots.length - side.length - 1}</b>}</button>)}</div>
    : <div className="jd-gal"><div className="jd-img">{cur ? <img className="contain" src={cur} alt="" data-testid="detail-photo" /> : <span className="jd-cat">{t(kind?.labelKey ?? x.kind)}</span>}</div>
          {shots.length > 1 && <div className="jd-thumbs" data-testid="detail-thumbs">{shots.map((u, i) => <button key={u} type="button" className={i === shot ? 'on' : ''} onClick={() => setShot(i)}><img src={u} alt="" loading="lazy" /></button>)}</div>}</div>
  return (
    <section className="jd" data-testid="listing-detail">
      {back}
      {many && gallery}
      <div className="jd-head">
        {!many && gallery}
        <div className="jd-chips"><span className="jd-chip">{t(kind?.labelKey ?? x.kind)}</span></div>
        <h2 data-testid="detail-title">{title}</h2>
        {!pc && payLine}
        <EligTags l={x} testid="detail-elig" />
        {pc && roomSum.length > 0 && <ul className="jd-sum">{roomSum.map(([k, v]) => <li key={k}><small>{k}</small><b>{v}</b></li>)}</ul>}
      </div>
      <div className="jd-grid">
        <div className="jd-main">
          {x.kind === 'room' && !(mine && !collected) && <RoomAsk key={x.id} id={x.id} facebook={facebook} />}
          {info.length > 0 && <><h3 className="jd-h">{t('listing.info')}</h3>
            <dl className="jd-box jd-kv">{info.map(([k, v]) => <div className="jd-row" data-testid="detail-attr" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
          {(x.address || pt) && <><h3 className="jd-h">{t('listing.place')}</h3>
            <div className="jd-box">
              {x.address && <p className="jd-addr" data-testid="detail-address">{placeText(x.address, language)}</p>}
              {pt && near && <p className="jd-near" data-testid="detail-near">{t('living.nearNote')}</p>}
              {pt ? <><SpotMap c={pt} title={x.address || x.title} near={near ? t('fact.near', { s: placeText(near, language) }) : undefined} /><a className="btn jd-dir" data-testid="detail-directions" href={directionsUrl(pt)} target="_blank" rel="noopener noreferrer">{near ? t('fact.toStation') : t('geo.directions')}</a></> : <p className="muted">{t('jobd.noPin')}</p>}
            </div></>}
          <h3 className="jd-h">{t('common.desc')}</h3>
          <div className="jd-box jd-doc" data-testid="detail-desc">
            {desc && <p className="jd-doc-text">{desc}</p>}
            <button className="link" data-testid="detail-translate" disabled={trBusy} onClick={() => void translate()}>{showTr ? t('listing.original') : t('listing.translate')}</button>
          </div>
          {!pc && report}
          {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
        </div>
        <aside className="jd-aside">
          {pc && payLine}
          {owner.data?.nickname && !collected && <b className="jd-aside-co">{owner.data.nickname}</b>}
          {mine && !collected ? <div className="jd-actions">{contact}</div> : <ContactButtons {...contactsOf(x, mobile)} facebook={facebook} other={!collected ? 'chat' : mobile ? 'sms' : phone ? 'call' : facebook ? 'fb' : ''}>{contact}</ContactButtons>}
          {pc && report}
        </aside>
      </div>
    </section>
  )
}
