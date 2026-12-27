import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigationType, useSearchParams } from 'react-router-dom'
import { directionsUrl, distanceLabel, requestPosition, type Coord } from '../../platform/geo/geo'
import ListingMap from '../../platform/geo/ListingMap'
import { useAsync } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { krText } from '../../platform/listings/krTerms'
import { placeText } from '../../platform/listings/placeName'
import { photosFor } from './photos'
import { useIsPc } from '../../platform/ui/useIsPc'
import { arrange, deptOf, filesFor, fits, hoursText, loadFiles, loadIndex, nameHit, pageId, pageNumbers, type Picks } from './data'
import { DEPTS, hosText, KINDS, langName, nationNames, pick, speakText } from './text'
import './hospital.css'

const LANG_IDS = ['vi', 'zh', 'en', 'th', 'mn', 'ru'] // 시안의 언어 칸
const DEPT_IDS = [0, 17, 2, 3, 4, 1] // 내과·치과·산부인과·정형외과·피부과·소아청소년과
const OPEN_IDS = ['now', 'sat', 'sun', 'night'] as const
const PAGE = 20
const flip = <T,>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v])

// 상세를 보고 돌아오면(뒤로) 고른 것·보던 자리를 그대로 둔다. 메뉴로 새로 들어오면 처음부터.
let kept: { region: string; gu: string; q: string; p: Picks; near: Coord | null; page: number; touched: boolean; y: number } | null = null

/** 병원 찾기(대표 2026-12-25 시안 '병원찾기_PC'): 찾기 줄 → 왼쪽 고르는 칸 · 가운데 목록 · 오른쪽 지도. 병원 자료는 정부 공개 자료, 언어는 자료에 적힌 것만. */
export default function Hospitals() {
  const { language } = useI18n(); const x = hosText(language); const pc = useIsPc(); const [sp] = useSearchParams()
  const back = useNavigationType() === 'POP'; const [k0] = useState(() => (back ? kept : null))
  const [region, setRegion] = useState(k0?.region ?? ''); const [gu, setGu] = useState(k0?.gu ?? ''); const [text, setText] = useState(k0?.q ?? ''); const [q, setQ] = useState(k0?.q ?? '')
  const dept0 = Number(sp.get('dept') ?? NaN)
  const [p, setP] = useState<Picks>(k0?.p ?? { langs: language === 'ko' ? [] : [language], depts: DEPTS[dept0] ? [dept0] : [], open: [] })
  const [near, setNear] = useState<Coord | null>(k0?.near ?? null); const [msg, setMsg] = useState(''); const [page, setPage] = useState(k0?.page ?? 1); const [hot, setHot] = useState(''); const [tel, setTel] = useState(''); const box = useRef<HTMLUListElement>(null); const top = useRef<HTMLDivElement>(null)
  // 화면 언어를 바꾸면 고른 언어도 따라간다(직접 고른 뒤에는 그대로)
  const touched = useRef(k0?.touched ?? false); useEffect(() => { if (!touched.current) setP((o) => ({ ...o, langs: language === 'ko' ? [] : [language] })) }, [language])
  const idx = useAsync(() => loadIndex(), []); const files = idx.data ? filesFor(idx.data, region, q, near).join() : ''
  const rows = useAsync(async () => (files ? loadFiles(files.split(',')) : null), [files])
  const word = deptOf(q); const list = useMemo(() => {
    const want: Picks = word === null ? p : { ...p, depts: [...new Set([...p.depts, word])] }
    return arrange((rows.data ?? []).filter((h) => (!gu || h.gu === gu) && fits(h, want) && (word !== null || nameHit(h, q))), p.langs, near)
  }, [rows.data, p, q, word, gu, near])
  const key = [region, gu, q, near?.lat, JSON.stringify(p)].join('|'); const seen = useRef(key); useEffect(() => { if (seen.current === key) return; seen.current = key; setPage(1); setHot('') }, [key])
  const shown = useMemo(() => list.slice((page - 1) * PAGE, page * PAGE), [list, page]); const pics = useMemo(() => photosFor(shown, p.depts), [shown, p.depts])
  const keep = () => { kept = { region, gu, q, p, near, page, touched: touched.current, y: window.scrollY } }
  const landed = useRef(!k0); useEffect(() => { if (!landed.current && shown.length) { landed.current = true; window.scrollTo(0, k0!.y) } }, [shown.length, k0])
  const set = (g: keyof Picks, v: string | number) => { if (g === 'langs') touched.current = true; setP((o) => ({ ...o, [g]: flip(o[g] as (string | number)[], v) })) }
  const goNear = () => { if (near) { setNear(null); return } requestPosition(navigator.geolocation, (c) => { setMsg(''); setRegion(''); setGu(''); setNear(c) }, () => setMsg(x('denied'))) }
  const pages = Math.ceil(list.length / PAGE); const go = (n: number) => { setPage(n); setHot(''); top.current?.scrollIntoView({ block: 'start' }) }
  const show = (id: string) => { setHot(id); const i = shown.findIndex((h) => h.id === id); box.current?.children[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  const guName = (g: string) => (language === 'ko' ? g : placeText(g, language)); const gus = idx.data?.regions.find((r) => r.s === region)?.gu ?? []
  const loading = idx.loading || rows.loading || (!!idx.data && !rows.data && !rows.error); const error = idx.error || rows.error
  const group = (title: string, ids: readonly (string | number)[], g: keyof Picks, label: (v: never) => string) => (
    <fieldset><legend>{title}</legend>{ids.map((v) => <label key={v}><input type="checkbox" checked={(p[g] as (string | number)[]).includes(v)} data-testid={`hos-${g}-${v}`} onChange={() => set(g, v)} /><span>{label(v as never)}</span></label>)}</fieldset>)
  const picks = <>
    {group(x('fLang'), LANG_IDS, 'langs', (v: string) => langName(language, v))}
    {group(x('fDept'), DEPT_IDS, 'depts', (v: number) => pick(language, DEPTS[v]))}
    {group(x('fOpen'), OPEN_IDS, 'open', (v: (typeof OPEN_IDS)[number]) => x(v))}</>
  return (
    <section className="pj hs" data-testid="hospitals">
      <h1>{x('title')}{!loading && !error && <small><b data-testid="hos-count">{list.length.toLocaleString()} {x('unit')}</b></small>}</h1>
      <form className="pj-bar" role="search" onSubmit={(e) => { e.preventDefault(); setQ(text); (document.activeElement as HTMLElement | null)?.blur() }}>
        <input data-testid="hos-q" placeholder={x('ph')} aria-label={x('ph')} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) setQ('') }} />
        <select value={region} aria-label={x('allArea')} data-testid="hos-region" onChange={(e) => { setRegion(e.target.value); setGu(''); setNear(null) }}><option value="">{x('allArea')}</option>{(idx.data?.regions ?? []).map((r) => <option key={r.s} value={r.s}>{krText(r.s, language)}</option>)}</select>
        {gus.length > 1 && <select value={gu} aria-label={x('allGu')} data-testid="hos-gu" onChange={(e) => setGu(e.target.value)}><option value="">{x('allGu')}</option>{gus.map(([g]) => <option key={g} value={g}>{guName(g)}</option>)}</select>}
        <select value={p.langs.length === 1 ? p.langs[0] : ''} aria-label={x('lang')} onChange={(e) => { touched.current = true; setP({ ...p, langs: e.target.value ? [e.target.value] : [] }) }}><option value="">{x('lang')}</option>{LANG_IDS.map((l) => <option key={l} value={l}>{langName(language, l)}</option>)}</select>
        <button type="submit">{x('find')}</button>
      </form>
      <div className="pj-g">
        {pc ? <div className="pj-f">{picks}</div> : <details className="pj-f"><summary>{x('filters')}</summary>{picks}</details>}
        <div className="pj-l" ref={top}>
          {msg && <p className="muted" role="alert">{msg}</p>}
          {!region && !near && !q && !loading && !error && <p className="hs-hint">{x('hint')}</p>}
          {error ? <p className="muted" role="alert">{x('fail')} <button type="button" className="chip" onClick={() => { idx.reload(); rows.reload() }}>{x('retry')}</button></p> : loading ? <p className="muted">{x('loading')}</p> : !list.length && <p className="muted" data-testid="hos-none">{x('none')}</p>}
          <ul className="jb-list hs-list" ref={box}>{!loading && shown.map((h, k) => { const c = h.lat !== null && h.lng !== null ? { lat: h.lat, lng: h.lng } : null; const hrs = hoursText(h.hours, language, x('weekday'))
            const where = [krText(h.sido, language), guName(h.gu)].filter(Boolean).join(' '); const mine = p.langs
            const tags = [...h.langs.filter((l) => mine.includes(l)), ...h.langs.filter((l) => !mine.includes(l))]; const cut = Math.max(3, mine.length) // 이름표는 셋까지, 나머지는 +n
            const nations = !h.langs.length || (mine.length > 0 && !h.langs.some((l) => mine.includes(l)))
            const to = idx.data ? `/hospital/${pageId(h, idx.data)}` : ''; const st = { list: true, pic: pics[k] }
            return <li key={h.id} className={hot === h.id ? 'hot' : ''} data-testid="hos-row">
              <Link to={to} state={st} onClick={keep} className="hs-a" tabIndex={-1} aria-hidden="true"><i className="hs-ph"><img src={pics[k].src} alt="" loading="lazy" title={pics[k].by} />{!pics[k].own && <em>{x('sample')}</em>}</i></Link>
              <div><b><Link to={to} state={st} onClick={keep} className="hs-n" data-testid="hos-open">{language !== 'ko' && h.en ? `${h.en} (${h.name})` : h.name}</Link></b>
                <p>{h.depts.length ? [...h.depts].sort((a, b) => Number(p.depts.includes(b)) - Number(p.depts.includes(a))).slice(0, 4).map((d) => pick(language, DEPTS[d])).join(' · ') : pick(language, KINDS[h.kind])}</p>
                <p>{where}{h.km !== null ? ` · ${distanceLabel(h.km)}` : ''} · {hrs || x('noHours')}</p>
                <div className="pj-tags">{tags.slice(0, cut).map((l) => <span key={l} className={mine.includes(l) ? 'on' : ''}>{speakText(language, l)}</span>)}{tags.length > cut && <span title={tags.slice(cut).map((l) => langName(language, l)).join(', ')}>+{tags.length - cut}</span>}
                  {nations && h.nations.length > 0 ? <span className="take">{x('takes', nationNames(language, h.nations))}</span> : h.reg && !h.langs.length && <span className="take">{x('reg')}</span>}
                  {h.er && <span className="take">{x('er')}</span>}</div></div>
              <div className="hs-go">{h.tel ? <a href={`tel:${h.tel.replace(/[^\d+]/g, '')}`} onClick={() => setTel(h.id)}>{pc && tel === h.id ? h.tel : x('call')}</a> : <span className="muted">{x('noTel')}</span>}
                {c && <a href={directionsUrl(c)} target="_blank" rel="noopener noreferrer">{x('dir')}</a>}</div>
            </li> })}</ul>
          {!loading && pages > 1 && <nav className="hs-pages" aria-label={x('pages')} data-testid="hos-pages">
            <button type="button" disabled={page === 1} aria-label={x('prev')} data-testid="hos-prev" onClick={() => go(page - 1)}>‹</button>
            {pageNumbers(page, pages).map((n, i) => (n ? <button type="button" key={n} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button> : <span key={`gap${i}`}>…</span>))}
            <button type="button" disabled={page === pages} aria-label={x('next')} data-testid="hos-next" onClick={() => go(page + 1)}>›</button></nav>}
          <div className="hs-note"><p>{x('note1')}</p><p>{x('note2')}</p><p>{x('src', idx.data?.asOf ?? '')} · <a href="/photos/hospitals/SOURCES.md" target="_blank" rel="noopener noreferrer">{x('photoSrc')}</a></p></div>
        </div>
        <aside className="pj-m"><div className="hs-map">{'geolocation' in navigator && <button type="button" className={near ? 'on' : ''} aria-pressed={!!near} data-testid="hos-near" onClick={goNear}>{x('near')}</button>}
          <ListingMap items={shown.map((h) => ({ id: h.id, title: h.name, lat: h.lat, lng: h.lng }))} focus={region || near || q ? `${key}|${page}` : ''} onPick={show} /></div></aside>
      </div>
    </section>
  )
}
