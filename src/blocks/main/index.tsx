import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'

const Home = lazyRetry(() => import('./screens').then((m) => ({ default: m.Home })))
const Search = lazyRetry(() => import('./screens').then((m) => ({ default: m.Search })))
const PostChooser = lazyRetry(() => import('./screens').then((m) => ({ default: m.PostChooser })))
const Soon = lazyRetry(() => import('./Soon'))
export const mainBlock: BlockDef = { id: 'main', path: '', labelKey: 'nav.home', icon: '🏡', routes: [{ path: '', element: <Home /> }, { path: 'search', element: <Search /> }, { path: 'post', element: <PostChooser /> }, { path: 'soon/:id', element: <Soon /> }] }
