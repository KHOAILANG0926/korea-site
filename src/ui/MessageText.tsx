import { useState } from 'react'
import { canTranslate } from '../core/translate'
import { useI18n } from '../i18n'

export default function MessageText({ text }: { text: string }) {
  const { t } = useI18n(); const [note, setNote] = useState(false)
  return <span>{text} <button className="link" onClick={() => setNote(!canTranslate() ? !note : note)}>{t('common.translate')}</button>{note && <em className="muted"> {t('common.translateOff')}</em>}</span>
}
