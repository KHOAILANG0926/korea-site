import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { validateImage } from '../../platform/data/files'
import { RepoError } from '../../platform/data/errors'
import { useRepo } from '../../platform/data/provider'
import { QNA_TOPICS, type QnaTopic } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import Gate from '../../platform/ui/Gate'
import { errorKey } from '../../platform/ui/errorText'
import { qnaText } from './text'
import './qna.css'

/** 질문하기: 주제 → 질문 → 자세한 이야기 → 사진 */
export default function QnaAsk() {
  const { t, language } = useI18n(); const x = qnaText(language); const repo = useRepo(); const nav = useNavigate()
  const [topic, setTopic] = useState<QnaTopic>('life'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [file, setFile] = useState<File | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const pick = (f: File | null) => { setMsg(''); try { if (f) validateImage(f); setFile(f) } catch (e) { setFile(null); setMsg(t(errorKey(e))) } }
  const submit = async () => {
    if (busy) return
    if (title.trim().length < 4) { setMsg(x('short')); return }
    setBusy(true); setMsg('')
    try { const imageUrl = file ? await repo.uploadImage(file) : null; nav(`/qna/${await repo.askQuestion({ topic, title, body, imageUrl })}`, { replace: true }) } catch (e) { setMsg(e instanceof RepoError && e.code === 'rate_limited' ? x('many') : t(errorKey(e))) } finally { setBusy(false) }
  }
  return (
    <section className="pj qa qa-new"><Link className="qa-back" to="/qna">‹ {x('title')}</Link><h1>{x('ask')}</h1>
      <Gate><form onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <fieldset><legend>{x('fTopic')}</legend><div className="qa-cats">{QNA_TOPICS.map((k) => <button type="button" key={k} className={k === topic ? 'on' : ''} aria-pressed={k === topic} data-testid={`ask-${k}`} onClick={() => setTopic(k)}>{x(k)}</button>)}</div></fieldset>
        <label>{x('fTitle')}<input data-testid="ask-title" maxLength={120} placeholder={x('fTitlePh')} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>{x('fBody')}<textarea data-testid="ask-body" maxLength={2000} rows={6} placeholder={x('fBodyPh')} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <label>{x('fPhoto')}<input type="file" accept="image/*" data-testid="ask-photo" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
        {file && <img className="qa-pre" src={URL.createObjectURL(file)} alt="" />}
        <p className="muted">{x('priv')}</p>{msg && <p role="alert" data-testid="ask-msg">{msg}</p>}
        <button type="submit" disabled={busy} data-testid="ask-submit">{x('submit')}</button>
      </form></Gate></section>
  )
}
