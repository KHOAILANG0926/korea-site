import { listingService } from '../../platform/listings/service'
import { messages } from './messages'

export const jobsBlock = listingService({
  id: 'jobs', path: 'jobs', labelKey: 'nav.jobs', icon: '💼', messages, titleKey: 'jobs.title', noteKey: 'jobs.note',
  kinds: [{ id: 'job', labelKey: 'kind.job', chatKind: 'job' }],
  shortcuts: [{ id: 'jobs', to: '/jobs', icon: 'briefcase', labelKey: 'nav.jobs', order: 10 }],
  popular: { kinds: ['job'], titleKey: 'home.popular', moreTo: '/jobs', newTo: '/jobs/new' },
  post: { to: '/jobs/new', icon: '💼', labelKey: 'kind.job', order: 10 },
})
