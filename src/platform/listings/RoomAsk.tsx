import React, { useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import { registerMessages, useI18n, type TextKey } from '../i18n'

type Turn = { q: string; a: string; message: string }
const QUICK = ['price', 'place', 'move'] as const
/** 방 상세의 'AI에게 묻기'(대표 2026-12-28): 글에 적힌 내용만 답하고, 없으면 올린 사람에게 보낼 문장을 복사하게 한다. 서버 연결 모드에서만 보인다. 질문은 저장하지 않는다. */
export default function RoomAsk({ id, facebook }: { id: string; facebook: string }) {
  const { t: tr, language } = useI18n(); const repo = useRepo(); const t = (k: string) => tr(k as TextKey)
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [turns, setTurns] = useState<Turn[]>([]); const [wait, setWait] = useState(''); const [err, setErr] = useState(''); const [copied, setCopied] = useState(-1)
  const busy = useRef(false)
  if (!repo.askRoom) return null
  const ask = async (text: string) => {
    const s = text.trim(); if (!s || busy.current || !repo.askRoom) return
    busy.current = true; setWait(s); setErr(''); setQ('')
    try { const r = await repo.askRoom(id, s, language, turns.map(({ q, a }) => ({ q, a }))); setTurns((x) => [...x, { q: s, a: r.answer, message: r.message }]) }
    catch (e) { const c = (e as { code?: string })?.code; setErr(t(c === 'rate_limited' ? 'ask.tooMany' : c === 'unsupported' ? 'ask.paused' : 'ask.failed')); setQ(s) } finally { busy.current = false; setWait('') }
  }
  const copy = (s: string, i: number) => { void navigator.clipboard?.writeText(s).then(() => setCopied(i), () => undefined) }
  if (!open) return <button type="button" className="btn btn--ghost ra-open" data-testid="ask-open" onClick={() => setOpen(true)}>{t('ask.title')}</button>
  return (
    <div className="ra" data-testid="ask-box">
      <b>{t('ask.title')}</b><small className="muted">{t('ask.note')}</small>
      {(turns.length > 0 || wait) && <div className="ra-log" aria-live="polite">
        {turns.map((x, i) => <React.Fragment key={i}><p className="ra-q">{x.q}</p><div className="ra-a" data-testid="ask-answer"><p>{x.a}</p>
          {x.message && <div className="ra-msg"><small>{t('ask.send')}</small><p data-testid="ask-message">{x.message}</p><div className="ra-act"><button type="button" className="chip" data-testid="ask-copy" onClick={() => copy(x.message, i)}>{t(copied === i ? 'ask.copied' : 'ask.copy')}</button>{facebook && <a className="chip" data-testid="ask-facebook" href={facebook} target="_blank" rel="noopener noreferrer">{t('ask.fb')}</a>}</div></div>}
        </div></React.Fragment>)}
        {wait && <><p className="ra-q">{wait}</p><p className="ra-a muted">{t('ask.wait')}</p></>}
      </div>}
      {err && <p className="muted" role="alert" data-testid="ask-error">{err}</p>}
      {turns.length === 0 && !wait && <div className="ra-act">{QUICK.map((k) => <button type="button" key={k} className="chip" data-testid={`ask-quick-${k}`} onClick={() => void ask(t(`ask.q.${k}`))}>{t(`ask.q.${k}`)}</button>)}</div>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(q) }}><input data-testid="ask-input" value={q} maxLength={300} aria-label={t('ask.ph')} placeholder={t('ask.ph')} onChange={(e) => setQ(e.target.value)} /><button className="btn" data-testid="ask-send" disabled={!q.trim() || !!wait}>{t('ask.go')}</button></form>
    </div>
  )
}

registerMessages({
  ko: { 'ask.title': '이 방에 대해 AI에게 묻기', 'ask.note': '글에 적힌 내용만 답합니다. 계약 전에 올린 사람에게 꼭 확인하세요.', 'ask.ph': '궁금한 점을 적어 주세요', 'ask.go': '묻기', 'ask.wait': '글을 읽고 있습니다…', 'ask.send': '이 문장을 올린 사람에게 보내 보세요', 'ask.copy': '복사', 'ask.copied': '복사했습니다', 'ask.fb': 'Facebook 열기',
    'ask.q.price': '보증금과 월세가 얼마예요?', 'ask.q.place': '위치가 어디예요?', 'ask.q.move': '언제 들어갈 수 있어요?', 'ask.tooMany': '질문이 너무 많습니다. 잠시 뒤 다시 물어봐 주세요.', 'ask.paused': '지금은 AI 답변을 쉬고 있습니다. 연락 버튼으로 물어봐 주세요.', 'ask.failed': '답하지 못했습니다. 다르게 물어보거나 연락 버튼으로 물어봐 주세요.' },
  vi: { 'ask.title': 'Hỏi AI về phòng này', 'ask.note': 'AI chỉ trả lời theo nội dung bài đăng. Hãy hỏi lại chủ bài trước khi ký hợp đồng.', 'ask.ph': 'Bạn muốn hỏi gì?', 'ask.go': 'Hỏi', 'ask.wait': 'Đang đọc bài đăng…', 'ask.send': 'Bạn gửi câu này cho chủ bài nhé', 'ask.copy': 'Sao chép', 'ask.copied': 'Đã sao chép', 'ask.fb': 'Mở Facebook',
    'ask.q.price': 'Cọc và tiền tháng bao nhiêu?', 'ask.q.place': 'Phòng ở đâu?', 'ask.q.move': 'Khi nào vào ở được?', 'ask.tooMany': 'Bạn hỏi hơi nhiều. Vui lòng thử lại sau ít phút.', 'ask.paused': 'AI đang tạm nghỉ. Hãy hỏi chủ bài bằng nút liên hệ.', 'ask.failed': 'AI chưa trả lời được. Hãy hỏi cách khác hoặc dùng nút liên hệ.' },
  en: { 'ask.title': 'Ask AI about this room', 'ask.note': 'AI answers only from the post. Check with the owner before signing.', 'ask.ph': 'What would you like to know?', 'ask.go': 'Ask', 'ask.wait': 'Reading the post…', 'ask.send': 'Send this to the owner', 'ask.copy': 'Copy', 'ask.copied': 'Copied', 'ask.fb': 'Open Facebook',
    'ask.q.price': 'How much are the deposit and rent?', 'ask.q.place': 'Where is the room?', 'ask.q.move': 'When can I move in?', 'ask.tooMany': 'Too many questions. Please try again in a few minutes.', 'ask.paused': 'AI answers are paused. Please use the contact button.', 'ask.failed': 'AI could not answer. Ask in another way or use the contact button.' },
})
