/** 번역 서버가 같은 번역을 진행 중(409)이면 기다렸다가 저장 결과를 받는다. 총 대기 > 서버 AI 제한시간(25초) + 여유. */
export const BUSY_WAIT_MS = 2500
export const BUSY_TRIES = 14 // 14번 × 2.5초 = 35초 (서버 AI 제한 25초 + 여유 10초)
export async function pollWhileBusy<T>(call: () => Promise<{ busy: boolean; value: T }>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((ok) => setTimeout(ok, ms))): Promise<T | undefined> {
  for (let i = 0; i < BUSY_TRIES; i++) {
    const r = await call()
    if (!r.busy) return r.value
    if (i < BUSY_TRIES - 1) await sleep(BUSY_WAIT_MS) // 마지막 시도 뒤에는 기다리지 않는다
  }
  return undefined
}
