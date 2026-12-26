import { useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { errorKey } from './errorText'

/** 저장 버튼 공용: 저장 중에는 다시 못 누르고, 끝나면 '저장했습니다' 또는 실패 이유를 버튼 옆에 보여 준다. */
export function useSave() {
  const { t } = useI18n(); const [s, setS] = useState<{ busy: boolean; ok?: boolean; text: string }>({ busy: false, text: '' }); const busy = useRef(false)
  const save = async (job: () => Promise<unknown>, done?: () => void) => {
    if (busy.current) return
    busy.current = true; setS({ busy: true, text: '' })
    try { await job(); done?.(); setS({ busy: false, ok: true, text: t('common.saved') }) } catch (e) { setS({ busy: false, ok: false, text: t(errorKey(e)) }) } finally { busy.current = false }
  }
  /** 내용을 다시 고치기 시작하면 지난 안내를 지운다. */
  const clear = () => setS((p) => (p.text ? { busy: false, text: '' } : p))
  const note = (testId: string) => <span role="status" data-testid={testId} style={{ marginLeft: 10, color: s.ok === false ? 'var(--danger, #c0271a)' : undefined }}>{s.text}</span>
  return { save, clear, busy: s.busy, note }
}
