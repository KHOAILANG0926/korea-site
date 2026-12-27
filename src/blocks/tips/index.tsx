import type { BlockDef } from '../../platform/blocks'
import { lazyRetry } from '../../platform/ui/lazyRetry'

const Tips = lazyRetry(() => import('./Tips'))
const TipDetail = lazyRetry(() => import('./TipDetail'))
export const tipsBlock: BlockDef = { id: 'tips', path: 'tips', labelKey: 'nav.tips', icon: '💡', routes: [{ path: '', element: <Tips /> }, { path: ':id', element: <TipDetail /> }] }
