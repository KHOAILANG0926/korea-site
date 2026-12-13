import { useEffect, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import { useI18n } from '../i18n'
import { errorKey } from './errorText'

/** 대화 글 + 번역 단추. 번역은 repo.translate(서버 함수)로, 내 사용 언어로 바꾼다. 서버에 번역이 없으면 안내만 보인다. */
/** auto: 자동 번역(상대 글이 내 언어와 다를 때 열자마자 번역 — 같은 메시지·언어는 서버에 저장된 번역을 쓴다). same: 글 언어가 내 언어와 같으면 번역 단추를 두지 않는다. */
export default function MessageText({ text, messageId, auto = false, same = false }: { text: string; messageId?: string; auto?: boolean; same?: boolean }) {
  const { t, language } = useI18n(); const repo = useRepo()
  const [out, setOut] = useState<string | null>(null); const [show, setShow] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false)
  const click = async () => {
    if (show) { setShow(false); return }
    if (out !== null) { setShow(true); return }
    if (!repo.translate) { setNote(t('common.translateOff')); return }
    setBusy(true); setNote('')
    try { setOut(await repo.translate(text, language, messageId)); setShow(true) }
    catch (e) { setNote(t((e as { code?: string })?.code === 'unsupported' ? 'common.translateOff' : errorKey(e))) }
    finally { setBusy(false) }
  }
  const tried = useRef(false)
  useEffect(() => { if (auto && !same && !tried.current && out === null && repo.translate) { tried.current = true; void click() } }, [auto, same]) // eslint-disable-line react-hooks/exhaustive-deps
  if (same) return <span>{text}</span>
  return <span>{show && out !== null ? out : text} <button className="link" disabled={busy} onClick={() => void click()}>{show ? t('common.original') : t('common.translate')}</button>{note && <em className="muted"> {note}</em>}</span>
}
