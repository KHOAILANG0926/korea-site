import { lazyRetry } from '../../platform/ui/lazyRetry'
import type { BlockDef } from '../../platform/blocks'
import { messages } from './messages'

const PlazaHome = lazyRetry(() => import('./screens').then((m) => ({ default: m.PlazaHome })))
const People = lazyRetry(() => import('./screens').then((m) => ({ default: m.People })))

export const plazaBlock: BlockDef = {
  id: 'plaza', path: 'plaza', labelKey: 'nav.plaza', icon: '⛲', messages,
  search: async (repo, q) => {
    const [people, rooms] = await Promise.all([repo.findPeople({ name: q }), repo.rooms()])
    return [
      ...people.map((p) => ({ id: p.character.memberId, title: p.character.name, subtitle: p.character.city, to: `/plaza/people?name=${encodeURIComponent(p.character.name)}` })),
      ...rooms.filter((r) => r.title.toLowerCase().includes(q.toLowerCase())).map((r) => ({ id: r.id, title: r.title, subtitle: '💬', to: '/plaza' })),
    ]
  },
  routes: [{ path: '', element: <PlazaHome /> }, { path: 'people', element: <People /> }],
}
