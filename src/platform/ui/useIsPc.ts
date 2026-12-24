import { useEffect, useState } from 'react'

const PC = '(min-width:900px)' // theme.css의 PC 기준과 같은 값
/** 화면이 PC 폭인지. 창 크기를 바꾸면 따라 바뀐다. */
export function useIsPc() {
  const [pc, setPc] = useState(() => window.matchMedia(PC).matches)
  useEffect(() => { const m = window.matchMedia(PC); const on = () => setPc(m.matches); on(); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  return pc
}
