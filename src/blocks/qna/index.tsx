import type { BlockDef } from '../../platform/blocks'
import { lazyRetry } from '../../platform/ui/lazyRetry'

const Qna = lazyRetry(() => import('./Qna'))
const QnaAsk = lazyRetry(() => import('./QnaAsk'))
const QnaDetail = lazyRetry(() => import('./QnaDetail'))
export const qnaBlock: BlockDef = { id: 'qna', path: 'qna', labelKey: 'nav.qna', icon: '❓', routes: [{ path: '', element: <Qna /> }, { path: 'new', element: <QnaAsk /> }, { path: ':id', element: <QnaDetail /> }] }
