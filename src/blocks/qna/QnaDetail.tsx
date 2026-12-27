import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { RepoError } from '../../platform/data/errors'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import type { ReportKind } from '../../platform/data/types'
import { isLang, languageName, useI18n } from '../../platform/i18n'
import { ago } from '../../platform/ui/ago'
import { errorKey } from '../../platform/ui/errorText'
import { Card, Others } from './Side'
import { qnaText, topicPhoto } from './text'
import { useQnaTexts } from './useQnaTexts'
import './qna.css'

/** 질문 하나(대표 2026-12-27 시안 승인): 질문 → 답변(고른 답이 맨 위) → 답변 쓰기. 글은 화면 언어로 번역해 보이고 원문도 볼 수 있다. */
export default function QnaDetail() {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const x = qnaText(language); const repo = useRepo(); const nav = useNavigate(); const { me, isStaff } = useSession()
  const r = useAsync((y) => y.question(id), [id]); const q = r.data?.id === id ? r.data : r.loading ? undefined : r.data; const [body, setBody] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [orig, setOrig] = useState(false)
  useEffect(() => { window.scrollTo(0, 0); setOrig(false); setMsg('') }, [id])
  const { tr, has } = useQnaTexts(q ? [q.id] : [], q ? [q.title, q.body, ...q.answers.map((a) => a.body)] : [], true); const show = (s: string) => (orig ? s : tr(s))
  const back = <Link className="qa-back" to="/qna">‹ {x('title')}</Link>
  if (r.error) return <section className="pj qa">{back}<p className="muted" role="alert">{x('fail')} <button type="button" className="chip" onClick={r.reload}>{x('retry')}</button></p></section>
  if (q === undefined) return <section className="pj qa">{back}<p className="muted">{x('loading')}</p></section>
  if (!q) return <section className="pj qa">{back}<p className="muted" data-testid="qna-gone">{x('gone')}</p></section>
  const auth = `/auth?redirect=${encodeURIComponent(`/qna/${id}`)}`
  const act = async (fn: () => Promise<unknown>, done?: () => void) => { if (!me) { nav(auth); return } if (busy) return; setBusy(true); setMsg(''); try { await fn(); done?.() } catch (e) { setMsg(e instanceof RepoError && e.code === 'rate_limited' ? x('many') : t(errorKey(e))) } finally { setBusy(false) } }
  const report = (kind: ReportKind, to: string) => { if (!me) { nav(auth); return } const why = window.prompt(t('common.reportReason')); if (why) void act(() => repo.report(kind, to, why), () => setMsg(t('common.reported'))) }
  const own = (owner: string, kind: ReportKind, to: string, after?: () => void) => <>{(owner === me?.id || isStaff) && <button type="button" className="qa-l" data-testid={`qna-remove-${kind}`} onClick={() => { if (window.confirm(x('removeAsk'))) void act(() => repo.removeQna(to), after) }}>{x('remove')}</button>}{owner !== me?.id && <button type="button" className="qa-l" onClick={() => report(kind, to)}>{t('common.report')}</button>}</>
  return (
    <section className="pj qa" data-testid="qna-detail">
      {back}
      <div className="qa-two">
        <div>
          <span className="qa-k">{x(q.topic)}</span><h1 data-testid="qna-title">{show(q.title)}</h1>
          <p className="qa-meta">{q.ownerName} · {isLang(q.lang) ? languageName(language, q.lang) : q.lang} · {ago(q.createdAt, language)} {own(q.ownerId, 'question', q.id, () => nav('/qna', { replace: true }))}</p>
          {q.body && <p className="qa-body">{show(q.body)}</p>}
          <div className="qa-photo"><img src={q.imageUrl ?? topicPhoto(q.topic, q.id)} alt="" className={q.imageUrl ? 'own' : ''} />{!q.imageUrl && <em>{x('sample')}</em>}</div>
          {has && <p className="qa-tr">{x('auto')} · <button type="button" className="qa-l" data-testid="qna-orig" onClick={() => setOrig(!orig)}>{x(orig ? 'trans' : 'orig')}</button></p>}
          <h2 className="qa-h">{x('answers')} {q.answers.length}</h2>
          {!q.answers.length && <p className="muted">{x('wait')}</p>}
          {q.answers.map((a) => <article key={a.id} className={a.id === q.bestId ? 'best' : ''} data-testid="qna-answer">
            <header><i>{(a.ownerName || '?').slice(0, 1).toUpperCase()}</i><b>{a.ownerName}</b><span>{ago(a.createdAt, language)}</span>{a.id === q.bestId && <em>{x('best')}</em>}</header>
            <p>{show(a.body)}</p>
            <footer>{a.ownerId === me?.id ? a.helpful > 0 && <span className="qa-n">{x('helpful')} {a.helpful}</span> : <button type="button" className={`qa-n${a.voted ? ' on' : ''}`} aria-pressed={a.voted} data-testid="qna-helpful" onClick={() => void act(() => repo.toggleHelpful(a.id))}>{x('helpful')}{a.helpful > 0 && ` ${a.helpful}`}</button>}
              {q.ownerId === me?.id && a.ownerId !== me.id && <button type="button" className="qa-n" data-testid="qna-pick" onClick={() => void act(() => repo.pickAnswer(a.id))}>{x(a.id === q.bestId ? 'unpick' : 'pick')}</button>}<span className="qa-r">{own(a.ownerId, 'answer', a.id)}</span></footer>
          </article>)}
          {msg && <p role="alert" data-testid="qna-msg">{msg}</p>}
          <form className="qa-write" onSubmit={(e) => { e.preventDefault(); if (body.trim().length >= 2) void act(() => repo.answerQuestion(q.id, body), () => setBody('')) }}>
            {me ? <><textarea data-testid="qna-body" rows={4} maxLength={2000} placeholder={x('aPh')} aria-label={x('aPh')} value={body} onChange={(e) => setBody(e.target.value)} /><button type="submit" disabled={busy || body.trim().length < 2} data-testid="qna-send">{x('send')}</button></> : <Link className="btn" to={auth} data-testid="qna-login">{x('login')}</Link>}
          </form>
          <p className="qa-meta">{x('note')}</p>
        </div>
        <aside><Card id={q.topic === 'health' ? 'hosp' : q.topic === 'work' ? 'part' : 'tips'} /><Others topic={q.topic} skip={q.id} /></aside>
      </div>
    </section>
  )
}
