import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'
import { messages } from './messages'

const Home = lazyRetry(() => import('./screens').then((m) => ({ default: m.Home })))
const Search = lazyRetry(() => import('./screens').then((m) => ({ default: m.Search })))
const PostChooser = lazyRetry(() => import('./screens').then((m) => ({ default: m.PostChooser })))
export const mainBlock: BlockDef = { id: 'main', path: '', labelKey: 'nav.home', icon: '🏡', messages, routes: [{ path: '', element: <Home /> }, { path: 'search', element: <Search /> }, { path: 'post', element: <PostChooser /> }] }
