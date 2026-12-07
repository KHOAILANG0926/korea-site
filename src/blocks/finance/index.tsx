import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'

const Finance = lazy(() => import('./Finance'))
export const financeBlock: BlockDef = { id: 'finance', path: 'finance', labelKey: 'nav.finance', icon: '💱', tab: true, routes: [{ path: '', element: <Finance /> }] }
