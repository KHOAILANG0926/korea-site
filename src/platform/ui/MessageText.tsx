import { useState } from 'react'
import { useRepo } from '../data/provider'
import { useI18n } from '../i18n'
import { errorKey } from './errorText'

/** 대화 글 + 번역 단추. 번역은 repo.translate(서버 함수)로, 내 사용 언어로 바꾼다. 서버에 번역이 없으면 안내만 보인다. */
export default function MessageText({ text, messageId }: { text: string; messageId?: string }) {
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
  return <span>{show && out !== null ? out : text} <button className="link" disabled={busy} onClick={() => void click()}>{show ? t('common.original') : t('common.translate')}</button>{note && <em className="muted"> {note}</em>}</span>
}
