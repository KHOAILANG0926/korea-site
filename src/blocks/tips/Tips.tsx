import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useI18n } from '../../platform/i18n'
import { useIsPc } from '../../platform/ui/useIsPc'
import { CATS, TIPS, tipText, type Cat, type Tip } from './data'
import './tips.css'

const PAGE = 9 // 카드 세 줄. 첫 쪽은 큰 글 하나가 더 있다

const Card = ({ x, big }: { x: Tip; big?: boolean }) => { const { language } = useI18n(); return (
  <Link to={`/tips/${x.id}`} className={big ? 'tp-big' : 'tp-card'} data-testid="tip"><img src={x.photo} alt="" loading={big ? undefined : 'lazy'} /><div><span>{tipText(language)[x.cat]}</span><h2>{x.title[language]}</h2><p>{x.sub[language]}</p></div></Link>) }

/** 생활 꿀팁 목록(대표 2026-12-27 시안 승인): 큰 글 하나 + 사진 카드 세 칸씩, 쪽 번호. 고른 주제·쪽은 주소에 남아 뒤로 가면 그대로다. */
export default function Tips() {
  const { t, language } = useI18n(); const pc = useIsPc(); const u = tipText(language); const [sp, setSp] = useSearchParams(); const top = useRef<HTMLDivElement>(null)
  const cat = CATS.find((c) => c === sp.get('cat')) ?? null; const list = TIPS.filter((x) => !cat || x.cat === cat)
  const first = cat ? null : list[0]; const rest = first ? list.slice(1) : list // 주제를 고르면 글이 적어 카드로만
  const pages = Math.max(1, Math.ceil(rest.length / PAGE)); const page = Math.min(pages, Math.max(1, Math.floor(Number(sp.get('page'))) || 1))
  const pick = (c: Cat | null) => setSp(c ? { cat: c } : {})
  const go = (n: number) => { setSp({ ...(cat ? { cat } : {}), ...(n > 1 ? { page: String(n) } : {}) }); top.current?.scrollIntoView({ block: 'start' }) }
  return (
    <section className="pj tp" data-testid="tips">
      <h1>{u.title}</h1>
      <div className="tp-cats" ref={top}>{[null, ...CATS].map((c) => <button type="button" key={c ?? 'all'} className={c === cat ? 'on' : ''} aria-pressed={c === cat} data-testid={`tip-cat-${c ?? 'all'}`} onClick={() => pick(c)}>{c ? u[c] : u.all}</button>)}</div>
      {!pc && <p className="mo-cnt"><b>{cat ? u[cat] : u.all}</b> {list.length} {t('listing.unit')}</p>}
      {first && page === 1 && <Card x={first} big />}
      <div className="tp-grid">{rest.slice((page - 1) * PAGE, page * PAGE).map((x) => <Card key={x.id} x={x} />)}</div>
      {pages > 1 && <nav className="tp-pages" aria-label={u.pages} data-testid="tip-pages">
        <button type="button" disabled={page === 1} aria-label={u.prev} onClick={() => go(page - 1)}>‹</button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((n) => <button type="button" key={n} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>)}
        <button type="button" disabled={page === pages} aria-label={u.next} onClick={() => go(page + 1)}>›</button></nav>}
    </section>
  )
}
