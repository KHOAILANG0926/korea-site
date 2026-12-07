import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'

const Inbox = lazy(() => import('./screens').then((m) => ({ default: m.Inbox })))
const Conversation = lazy(() => import('./screens').then((m) => ({ default: m.Conversation })))
export const chatBlock: BlockDef = { id: 'chat', path: 'chat', labelKey: 'nav.chat', icon: '💬', tab: true, routes: [{ path: '', element: <Inbox /> }, { path: ':id', element: <Conversation /> }] }
