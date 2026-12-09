import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'
import { messages } from './messages'

const Finance = lazyRetry(() => import('./Finance'))
export const financeBlock: BlockDef = { id: 'finance', path: 'finance', labelKey: 'nav.finance', icon: '💱', messages, routes: [{ path: '', element: <Finance /> }] }
