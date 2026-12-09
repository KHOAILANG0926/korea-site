import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'

const Me = lazyRetry(() => import('./screens').then((m) => ({ default: m.Me })))
const Favorites = lazyRetry(() => import('./screens').then((m) => ({ default: m.Favorites })))
const Notices = lazyRetry(() => import('./screens').then((m) => ({ default: m.Notices })))
// 내 정보 블록이 관심·알림 화면도 맡는다(주소는 /favorites, /notices — app/registry의 extraPaths).
export const meBlock: BlockDef = { id: 'me', path: 'me', labelKey: 'nav.me', icon: '👤', routes: [{ path: '', element: <Me /> }] }
export const favoritesBlock: BlockDef = { id: 'favorites', path: 'favorites', labelKey: 'nav.favorites', icon: '♡', routes: [{ path: '', element: <Favorites /> }] }
export const noticesBlock: BlockDef = { id: 'notices', path: 'notices', labelKey: 'nav.notices', icon: '🔔', routes: [{ path: '', element: <Notices /> }] }
