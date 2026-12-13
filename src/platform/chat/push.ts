// 웹 푸시 켜기·끄기(#65 04). 서비스 워커(/sw.js)를 등록하고 브라우저 구독을 서버(DB)에 저장한다.
import type { Repo } from '../data/repo'

export type PushState = 'unsupported' | 'off' | 'on' | 'denied'

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// 공개 열쇠(base64url) → 구독에 넣는 바이트
export function keyBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
const b64url = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '')

export async function pushState(repo: Repo): Promise<PushState> {
  if (!supported() || !repo.pushKey || !(await repo.pushKey())) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration('/sw.js')
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off'
}

export async function enablePush(repo: Repo): Promise<PushState> {
  const key = supported() && repo.pushKey ? await repo.pushKey() : null
  if (!key || !repo.savePushSubscription) return 'unsupported'
  if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'denied' : 'off'
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource }))
  await repo.savePushSubscription({ endpoint: sub.endpoint, p256dh: b64url(sub.getKey('p256dh')), auth: b64url(sub.getKey('auth')) })
  return 'on'
}

export async function disablePush(repo: Repo): Promise<PushState> {
  const sub = await (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription()
  if (sub) { await repo.deletePushSubscription?.(sub.endpoint).catch(() => undefined); await sub.unsubscribe() }
  return 'off'
}
