import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'
import { messages } from './messages'

const Board = lazy(() => import('./screens').then((m) => ({ default: m.Board })))
const Form = lazy(() => import('./screens').then((m) => ({ default: m.Form })))
const Detail = lazy(() => import('./screens').then((m) => ({ default: m.Detail })))

export const livingBlock: BlockDef = {
  id: 'living', path: 'living', labelKey: 'nav.living', icon: '🏠', messages,
  kinds: [{ id: 'room', labelKey: 'kind.room' }, { id: 'used', labelKey: 'kind.used' }, { id: 'shop', labelKey: 'kind.shop' }],
  shortcuts: [
    { id: 'living', to: '/living', icon: 'home', labelKey: 'nav.living', order: 20 },
    { id: 'used', to: '/living?kind=used', icon: 'bag', labelKey: 'kind.used', order: 30 },
    { id: 'room', to: '/living?kind=room', icon: 'bed', labelKey: 'kind.room', order: 40 },
  ],
  picks: [
    { id: 'shop', kind: 'shop', to: '/living?kind=shop', icon: 'bag', labelKey: 'home.recShop', subKey: 'home.recShopSub', newTo: '/living/new', tone: 'shop', order: 10 },
    { id: 'room', kind: 'room', to: '/living?kind=room', icon: 'home', labelKey: 'home.recRoom', subKey: 'home.recRoomSub', newTo: '/living/new', tone: 'room', order: 20 },
  ],
  post: { to: '/living/new', icon: '🏠', labelKey: 'living.title', order: 20 },
  search: async (repo, q) => (await repo.listings({ kinds: ['room', 'used', 'shop'], query: q })).map((l) => ({ id: l.id, title: l.title, subtitle: l.city, to: `/living/${l.id}` })),
  routes: [{ path: '', element: <Board /> }, { path: 'new', element: <Form /> }, { path: ':id', element: <Detail /> }],
}
