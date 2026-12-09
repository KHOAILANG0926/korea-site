import { lazy } from 'react'
import type { BlockDef } from '../../platform/blocks'
import { messages } from './messages'

const Board = lazy(() => import('./screens').then((m) => ({ default: m.Board })))
const Form = lazy(() => import('./screens').then((m) => ({ default: m.Form })))
const Detail = lazy(() => import('./screens').then((m) => ({ default: m.Detail })))

export const jobsBlock: BlockDef = {
  id: 'jobs', path: 'jobs', labelKey: 'nav.jobs', icon: '💼', messages,
  kinds: [{ id: 'job', labelKey: 'kind.job', chatKind: 'job' }],
  shortcuts: [{ id: 'jobs', to: '/jobs', icon: 'briefcase', labelKey: 'nav.jobs', order: 10 }],
  popular: { kinds: ['job'], titleKey: 'home.popular', moreTo: '/jobs', newTo: '/jobs/new' },
  post: { to: '/jobs/new', icon: '💼', labelKey: 'kind.job', order: 10 },
  search: async (repo, q) => (await repo.listings({ kinds: ['job'], query: q })).map((l) => ({ id: l.id, title: l.title, subtitle: l.city, to: `/jobs/${l.id}` })),
  routes: [{ path: '', element: <Board /> }, { path: 'new', element: <Form /> }, { path: ':id', element: <Detail /> }],
}
