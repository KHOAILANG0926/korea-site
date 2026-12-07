import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'

const Board = lazy(() => import('./screens').then((m) => ({ default: m.Board })))
const Form = lazy(() => import('./screens').then((m) => ({ default: m.Form })))
const Detail = lazy(() => import('./screens').then((m) => ({ default: m.Detail })))

export const livingBlock: BlockDef = {
  id: 'living', path: 'living', labelKey: 'nav.living', icon: '🏠', tab: true,
  search: async (repo, q) => (await repo.listings({ kinds: ['room', 'used', 'shop'], query: q })).map((l) => ({ id: l.id, title: l.title, subtitle: l.city, to: `/living/${l.id}` })),
  routes: [{ path: '', element: <Board /> }, { path: 'new', element: <Form /> }, { path: ':id', element: <Detail /> }],
}
