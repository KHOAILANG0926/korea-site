// 글 메시지 전달: 내 다른 대화방을 골라 같은 글을 새 메시지로 보낸다(원래 대화방의 답장·번역 기록은 따라가지 않음).
import { useState } from 'react'
import { useAsync } from '../../platform/data/provider'
import { PLAZA_ROOM } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'

export default function ForwardPicker({ fromId, onSend, onCancel }: { fromId: string; onSend: (threadId: string) => void; onCancel: () => void }) {
  const { t } = useI18n(); const threads = useAsync((r) => r.threads(), [])
  const [pick, setPick] = useState('')
  const list = (threads.data ?? []).filter((s) => s.thread.id !== fromId)
  return (
    <div className="row cm-forward" data-testid="forward-box">
      <select data-testid="forward-pick" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t('chat.forward')}>
        <option value="">{t('chat.forwardPick')}</option>
        {list.map((s) => <option key={s.thread.id} value={s.thread.id}>{s.thread.id === PLAZA_ROOM ? t('plaza.common') : s.title}</option>)}
      </select>
      <button type="button" data-testid="forward-send" disabled={!pick} onClick={() => onSend(pick)}>{t('chat.forward')}</button>
      <button type="button" onClick={onCancel}>{t('common.cancel')}</button>
    </div>
  )
}
