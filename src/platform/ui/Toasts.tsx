import { useEffect, useState } from 'react'
import { reportError, subscribeErrors } from '../data/errorBus'
import { useI18n } from '../i18n'
import { errorKey } from './errorText'

/** 잡히지 않은 예외·약속 실패를 화면 아래에 잠깐 알린다. 레이아웃에 한 번만 둔다. */
export default function Toasts() {
  const { t } = useI18n(); const [items, setItems] = useState<{ id: number; text: string }[]>([])
  useEffect(() => {
    let n = 0
    const off = subscribeErrors((e) => {
      const id = ++n; setItems((l) => [...l.slice(-2), { id, text: t(errorKey(e)) }])
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 4000)
    })
    const onRej = (ev: PromiseRejectionEvent) => { ev.preventDefault(); reportError(ev.reason) }
    const onErr = (ev: ErrorEvent) => reportError(ev.error ?? ev.message)
    window.addEventListener('unhandledrejection', onRej); window.addEventListener('error', onErr)
    return () => { off(); window.removeEventListener('unhandledrejection', onRej); window.removeEventListener('error', onErr) }
  }, [t])
  if (items.length === 0) return null
  return <div className="toasts" role="status" aria-live="polite">{items.map((i) => <p key={i.id} className="toast" data-testid="toast">{i.text}</p>)}</div>
}
