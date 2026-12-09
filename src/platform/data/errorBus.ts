// 화면 어디서든 난 오류를 한 곳으로 모아 사용자에게 알린다(조용히 실패하지 않게).
// 저장소 호출을 `void repo.x()`로 던져 둔 곳, 불러오기 실패, 잡히지 않은 예외가 모두 여기로 온다.
type Listener = (e: unknown) => void
const listeners = new Set<Listener>()
let last: { msg: string; at: number } | null = null

export function subscribeErrors(fn: Listener): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }

/** 같은 오류가 짧은 시간에 반복되면 한 번만 알린다. */
export function reportError(e: unknown, now = Date.now()): void {
  const msg = e instanceof Error ? e.message : String(e)
  if (last && last.msg === msg && now - last.at < 2000) return
  last = { msg, at: now }
  listeners.forEach((fn) => { try { fn(e) } catch { /* 알림 실패가 앱을 멈추지 않게 */ } })
}
export const resetErrorBus = () => { last = null; listeners.clear() }

/** 약속(Promise)이 실패해도 앱이 멈추지 않게: 오류는 알림으로 보내고 호출한 쪽에는 성공/실패만 돌려준다. */
export async function guard<T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try { return { ok: true, value: await p } } catch (e) { reportError(e); return { ok: false } }
}
