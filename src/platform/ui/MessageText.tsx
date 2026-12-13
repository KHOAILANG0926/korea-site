import { useEffect, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import { useI18n } from '../i18n'
import { errorKey } from './errorText'

/** 대화 글 + 번역 단추. 번역은 repo.translate(서버 함수)로, 내 사용 언어로 바꾼다. 서버에 번역이 없으면 안내만 보인다. */
/** 확정 시안 v2: 번역이 보이면 번역문을 본문으로, 원문은 '원문 보기'로 아래에 펼친다. auto: 자동 번역(상대 글이 내 언어와 다를 때 열자마자 번역 — 같은 메시지·언어는 서버에 저장된 번역을 쓴다). same: 글 언어가 내 언어와 같으면 번역 단추를 두지 않는다. */
export default function MessageText({ text, messageId, auto = false, same = false }: { text: string; messageId?: string; auto?: boolean; same?: boolean }) {
  const { t, language } = useI18n(); const repo = useRepo()
  const [out, setOut] = useState<string | null>(null); const [show, setShow] = useState(false); const [raw, setRaw] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  // 원문(수정)이나 내 언어가 바뀌면 이전 번역을 버린다 — 진행 중이던 번역 결과도 받지 않는다
  const key = `${language}\u0000${text}`; const keyRef = useRef(key); const tried = useRef(false)
  useEffect(() => { if (keyRef.current === key) return; keyRef.current = key; setOut(null); setShow(false); setRaw(false); setNote(''); setBusy(false); tried.current = false }, [key])
  const click = async () => {
    if (show) { setRaw((v) => !v); return } // 번역이 보이는 동안에는 원문을 펼치고 접는다
    if (out !== null) { setShow(true); return }
    if (!repo.translate) { setNote(t('common.translateOff')); return }
    setBusy(true); setNote('')
    const asked = key
    try { const r = await repo.translate(text, language, messageId); if (keyRef.current === asked) { setOut(r); setShow(true) } }
    catch (e) { if (keyRef.current === asked) setNote(t(String((e as Error)?.message ?? '').endsWith('budget_exhausted') ? 'common.translatePaused' : (e as { code?: string })?.code === 'unsupported' ? 'common.translateOff' : errorKey(e))) }
    finally { if (keyRef.current === asked) setBusy(false) }
  }
  useEffect(() => { if (auto && !same && !tried.current && out === null && repo.translate) { tried.current = true; void click() } }, [auto, same, key, out]) // eslint-disable-line react-hooks/exhaustive-deps
  if (same) return <p className="mt-main">{text}</p>
  const shown = show && out !== null
  return (
    <>
      <p className="mt-main">{shown ? out : text}</p>
      <div className="mt-sub">
        {shown && raw && <p className="mt-raw">{text}</p>}
        <div className="mt-foot">{note && <em className="muted">{note}</em>}<button type="button" className="mt-link" data-testid="msg-translate" disabled={busy} onClick={() => void click()}>{shown ? t(raw ? 'chat.hideOriginal' : 'chat.showOriginal') : t('common.translate')}</button></div>
      </div>
    </>
  )
}
