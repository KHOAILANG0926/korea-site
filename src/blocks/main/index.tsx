import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'

const Home = lazy(() => import('./screens').then((m) => ({ default: m.Home })))
const Search = lazy(() => import('./screens').then((m) => ({ default: m.Search })))
const PostChooser = lazy(() => import('./screens').then((m) => ({ default: m.PostChooser })))
export const mainBlock: BlockDef = { id: 'main', path: '', labelKey: 'nav.home', icon: '🏡', routes: [{ path: '', element: <Home /> }, { path: 'search', element: <Search /> }, { path: 'post', element: <PostChooser /> }] }
