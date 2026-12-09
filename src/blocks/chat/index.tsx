import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'

const Inbox = lazyRetry(() => import('./screens').then((m) => ({ default: m.Inbox })))
const Conversation = lazyRetry(() => import('./screens').then((m) => ({ default: m.Conversation })))
export const chatBlock: BlockDef = { id: 'chat', path: 'chat', labelKey: 'nav.chat', icon: '💬', routes: [{ path: '', element: <Inbox /> }, { path: ':id', element: <Conversation /> }] }
