import type { BlockDef } from '../../platform/blocks'
import { lazyRetry } from '../../platform/ui/lazyRetry'

const Hospitals = lazyRetry(() => import('./Hospitals'))
const HospitalDetail = lazyRetry(() => import('./HospitalDetail'))
export const hospitalBlock: BlockDef = { id: 'hospital', path: 'hospital', labelKey: 'nav.hospital', icon: '🏥', routes: [{ path: '', element: <Hospitals /> }, { path: ':id', element: <HospitalDetail /> }] }
