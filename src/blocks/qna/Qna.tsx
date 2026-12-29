import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAsync } from '../../platform/data/provider'
import { QNA_TOPICS, type QnaTopic } from '../../platform/data/types'
import { isLang, languageName, useI18n } from '../../platform/i18n'
import { ago } from '../../platform/ui/ago'
import { Icon } from '../../platform/ui/icons'
import { useIsPc } from '../../platform/ui/useIsPc'
import { Card, Others } from './Side'
import { qnaText, topicPhoto } from './text'
import { useQnaTexts } from './useQnaTexts'
import './qna.css'

const PAGE = 10
/** 쪽 번호 앞뒤로 다섯 개까지 */
export const around = (page: number, pages: number) => { const n = Math.min(5, pages); const a = Math.max(1, Math.min(page - 2, pages - n + 1)); return Array.from({ length: n }, (_, i) => a + i) }

/** 질문/답변 목록(대표 2026-12-27 시안 승인). 주제·찾는 말·쪽은 주소에 남아 뒤로 가면 그대로다. */
export default function Qna() {
  const { t: tt, language } = useI18n(); const pc = useIsPc(); const x = qnaText(language); const [sp, setSp] = useSearchParams(); const top = useRef<HTMLDivElement>(null)
  const topic = QNA_TOPICS.find((t) => t === sp.get('topic')) ?? null; const q = sp.get('q') ?? ''; const page = Math.max(1, Math.floor(Number(sp.get('page'))) || 1); const [text, setText] = useState(q)
  const put = (o: { topic?: QnaTopic | null; q?: string; page?: number }) => { const n = { topic, q, page: 1, ...o }; setSp({ ...(n.topic ? { topic: n.topic } : {}), ...(n.q.trim() ? { q: n.q.trim() } : {}), ...(n.page > 1 ? { page: String(n.page) } : {}) }) }
  const r = useAsync((repo) => repo.questions({ topic, query: q, page, perPage: PAGE }), [topic, q, page]); const rows = r.data?.rows ?? []; const pages = Math.ceil((r.data?.total ?? 0) / PAGE)
  const { tr } = useQnaTexts(rows.map((y) => y.id), rows.flatMap((y) => [y.title, y.lead])); const go = (n: number) => { put({ page: n }); top.current?.scrollIntoView({ block: 'start' }) }
  const ask = <Link to="/qna/new" className="qa-ask" data-testid="qna-new">{x('ask')}</Link>
  return (
    <section className="pj qa" data-testid="qna">
      {pc ? <h1>{x('title')}</h1> : <div className="mo-h"><h1>{x('title')}</h1>{ask}</div>}
      <form className="pj-bar" role="search" onSubmit={(e) => { e.preventDefault(); put({ q: text }) }}>
        <input data-testid="qna-q" placeholder={x('ph')} aria-label={x('ph')} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value && q) put({ q: '' }) }} />
        <button type="submit" data-testid="qna-find" aria-label={x('find')}>{pc ? x('find') : Icon.search({ size: 22 })}</button>{pc && ask}
      </form>
      <div className="qa-cats" ref={top}>{[null, ...QNA_TOPICS].map((t) => <button type="button" key={t ?? 'all'} className={t === topic ? 'on' : ''} aria-pressed={t === topic} data-testid={`qna-topic-${t ?? 'all'}`} onClick={() => put({ topic: t })}>{x(t ?? 'all')}</button>)}</div>
      <div className="qa-two">
        <div>
          {!pc && !!r.data?.total && <p className="mo-cnt"><b>{x(topic ?? 'all')}</b> {r.data.total} {tt('listing.unit')}<span>{tt('listing.latest')}</span></p>}
          {r.error ? <p className="muted" role="alert">{x('fail')} <button type="button" className="chip" onClick={r.reload}>{x('retry')}</button></p> : r.loading && !r.data ? <p className="muted">{x('loading')}</p>
            : !rows.length && <div className="qa-none" data-testid="qna-none"><img src="/photos/jobs/office.webp" alt="" /><h2>{x(topic || q ? 'noHit' : 'none')}</h2><p>{x(topic || q ? 'noHitS' : 'noneS')}</p><Link to="/qna/new" className="btn">{x('ask')}</Link></div>}
          <ul className="qa-list">{rows.map((y) => <li key={y.id} data-testid="qna-row"><Link to={`/qna/${y.id}`}>
            <div><span className="qa-k">{x(y.topic)}</span><b>{tr(y.title)}</b>{y.lead && <p>{tr(y.lead)}</p>}<small><strong className={y.answers ? '' : 'wait'}>{y.answers ? x('count', y.answers) : x('wait')}</strong> · {isLang(y.lang) ? languageName(language, y.lang) : y.lang} · {ago(y.createdAt, language)}</small></div>
            <img src={y.imageUrl ?? topicPhoto(y.topic, y.id)} alt="" loading="lazy" /></Link></li>)}</ul>
          {pages > 1 && <nav className="qa-pages" aria-label={x('pages')} data-testid="qna-pages"><button type="button" disabled={page <= 1} aria-label={x('prev')} onClick={() => go(page - 1)}>‹</button>{around(page, pages).map((n) => <button type="button" key={n} aria-current={n === page ? 'page' : undefined} onClick={() => go(n)}>{n}</button>)}<button type="button" disabled={page >= pages} aria-label={x('next')} onClick={() => go(page + 1)}>›</button></nav>}
        </div>
        <aside><Others /><Card id="hosp" /><Card id="part" /></aside>
      </div>
    </section>
  )
}
