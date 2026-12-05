// 화면이 쓰는 저장소는 여기 한 곳. 실제 DB가 연결되면 이 파일에서 어댑터만 바꾼다(VITE_SUPABASE_URL 설정 시).
import { useSyncExternalStore } from 'react'
import { LocalStore } from './localStore'

export const DB_CONNECTED = false // 전용 Supabase 프로젝트 연결 전. 연결되면 어댑터 교체 + true.
const storage = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {} }
const session = typeof sessionStorage !== 'undefined' ? sessionStorage : null
export const store = new LocalStore(storage, Date.now, session)

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === 'gh_local_state_v1') store.reload() }) // 다른 탭의 변경 반영
  setInterval(() => store.heartbeat(), 30_000)
}

export function useStore<T>(read: () => T): T {
  // 상태 객체가 바뀔 때만 다시 읽도록 snapshot 대신 버전 문자열을 구독
  useSyncExternalStore(store.subscribe, () => JSON.stringify(store.snapshot()).length + ':' + store.snapshot().messages.length + ':' + store.snapshot().currentMemberId)
  return read()
}
export * from './types'
export { StoreError } from './localStore'
