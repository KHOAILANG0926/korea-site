import { useMemo } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { directionsUrl } from '../../platform/geo/geo'
import SpotMap from '../../platform/geo/SpotMap'
import { useAsync } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { krText } from '../../platform/listings/krTerms'
import { placeText } from '../../platform/listings/placeName'
import { useIsPc } from '../../platform/ui/useIsPc'
import { clock, findHospital, koreaNow, loadIndex, openAt } from './data'
import { photosFor, type HosPhoto } from './photos'
import { DAYS, DEPTS, hosText, KINDS, nationNames, pick, speakText } from './text'
import Interpreter from './Interpreter'
import './hospital.css'

/** 병원 상세(대표 2026-12-27 "병원을 클릭하면 클릭이 안 돼"): 일자리·방 상세와 같은 틀. 자료에 있는 값만 보인다. */
export default function HospitalDetail() {
  const { id = '' } = useParams(); const { language } = useI18n(); const x = hosText(language); const pc = useIsPc(); const nav = useNavigate()
  const st = useLocation().state as { list?: boolean; pic?: HosPhoto } | null
  const d = useAsync(() => findHospital(id), [id]); const idx = useAsync(() => loadIndex(), []); const h = d.data
  const pic = useMemo(() => st?.pic ?? (h ? photosFor([h], [])[0] : null), [h, st?.pic])
  const back = <Link className="jd-back" to="/hospital" data-testid="hos-back" onClick={(e) => { if (st?.list) { e.preventDefault(); nav(-1) } }}>← {x('listOf')}</Link>
  if (d.loading) return <p className="muted">{x('loading')}</p>
  if (d.error) return <section className="jd hd">{back}<p className="muted" role="alert">{x('fail')} <button type="button" className="chip" onClick={() => d.reload()}>{x('retry')}</button></p></section>
  if (!h || !pic) return <section className="jd hd">{back}<p className="muted" data-testid="hos-gone">{x('gone')}</p></section>
  const now = koreaNow(); const open = openAt(h, now.day, now.min); const c = h.lat !== null && h.lng !== null ? { lat: h.lat, lng: h.lng } : null
  const time = (i: number) => { const w = h.hours?.[i]; return w ? `${clock(w[0])} ~ ${clock(w[1])}` : '' }
  const area = [krText(h.sido, language), language === 'ko' ? h.gu : placeText(h.gu, language)].filter(Boolean).join(' '); const addr = `${h.sido} ${h.addr}`; const foreign = h.nations.length ? x('takes', nationNames(language, h.nations)) : h.reg ? x('reg') : ''
  const sum = [[x('fDept'), h.depts.slice(0, 2).map((v) => pick(language, DEPTS[v])).join(' · ') + (h.depts.length > 2 ? ` +${h.depts.length - 2}` : '')], [x('today'), time(now.day) || (h.hours ? x('noDay') : '')], [x('place'), area]].filter(([, v]) => v)
  const row = (k: string, v: string, on = false) => v && <div className={`jd-row${on ? ' now' : ''}`} key={k} data-testid="hos-attr"><dt>{k}</dt><dd>{v}</dd></div>
  const tel = h.tel.replace(/[^\d+]/g, '')
  return (
    <section className="jd hd" data-testid="hospital-detail">
      {back}
      <div className="jd-head">
        <div className="jd-img"><img src={pic.src.replace('/hospitals/', '/hospitals/l/')} alt="" title={pic.by} data-testid="hos-photo" />{!pic.own && <em>{x('sample')}</em>}</div>
        <div className="jd-chips"><span className="jd-chip">{pick(language, KINDS[h.kind])}</span>{h.hours && <span className={`jd-chip${open ? ' on' : ''}`}>{x(open ? 'openNow' : 'closed')}</span>}{h.er && <span className="jd-chip">{x('er')}</span>}</div>
        <h2 data-testid="hos-name">{language !== 'ko' && h.en ? h.en : h.name}</h2>
        {h.en && <p className="jd-co">{language !== 'ko' ? h.name : h.en}</p>}
        <ul className="jd-sum">{sum.map(([k, v]) => <li key={k}><small>{k}</small><b>{v}</b></li>)}</ul>
      </div>
      <div className="jd-grid">
        <div className="jd-main">
          <h3 className="jd-h">{x('site')}</h3>
          <dl className="jd-box jd-kv jd-doc-kv">{row(x('langs'), h.langs.map((l) => speakText(language, l)).join(', '))}{row(x('foreign'), foreign)}{row(x('fDept'), h.depts.map((v) => pick(language, DEPTS[v])).join(', '))}{row(x('phone'), h.tel || x('noTel'))}</dl>
          <Interpreter />
          <h3 className="jd-h">{x('hours')}</h3>
          <dl className="jd-box jd-kv">{h.hours ? DAYS[language].map((n, i) => row(n, time(i) || x('noDay'), i === now.day)) : <p className="muted">{x('noHours')}</p>}</dl>
          <h3 className="jd-h">{x('place')}</h3>
          <div className="jd-box">
            {language !== 'ko' && <p className="jd-addr">{area}</p>}<p className="jd-addr" data-testid="hos-addr">{language !== 'ko' && <small className="muted">{x('addrKo')}: </small>}<span lang="ko">{addr}</span></p>
            {c ? <><SpotMap c={c} title={h.name} /><a className="btn jd-dir" href={directionsUrl(c)} target="_blank" rel="noopener noreferrer">{x('dir')}</a></> : <p className="muted">{x('noPin')}</p>}
          </div>
          <div className="hs-note"><p>{x('note1')}</p><p>{x('note2')}</p><p>{x('src', idx.data?.asOf ?? '')} · <a href="/photos/hospitals/SOURCES.md" target="_blank" rel="noopener noreferrer">{x('photoSrc')}</a></p></div>
        </div>
        <aside className="jd-aside">
          <b className="jd-aside-co">{h.name}</b>
          {pc && (h.tel ? <a className="hs-tel" href={`tel:${tel}`}>{h.tel}</a> : <span className="muted">{x('noTel')}</span>)}
          <div className="jd-actions">{h.tel && <a className="btn jd-call" data-testid="hos-call" href={`tel:${tel}`}>{x('call')}</a>}{c && <a className="btn btn--ghost" data-testid="hos-dir" href={directionsUrl(c)} target="_blank" rel="noopener noreferrer">{x('dir')}</a>}</div>
        </aside>
      </div>
    </section>
  )
}
