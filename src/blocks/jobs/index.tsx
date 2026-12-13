import { listingService } from '../../platform/listings/service'
import { messages } from './messages'

export const jobsBlock = listingService({
  id: 'jobs', path: 'jobs', labelKey: 'nav.jobs', icon: '💼', messages, titleKey: 'jobs.title', variant: 'job',
  kinds: [{ id: 'job', labelKey: 'kind.job', chatKind: 'job', apply: true, fields: [
    { key: 'visa', labelKey: 'jobs.visa' }, { key: 'korean', labelKey: 'jobs.korean' },
    { key: 'dorm', labelKey: 'jobs.dorm' }, { key: 'hours', labelKey: 'jobs.hours' },
  ] }],
  shortcuts: [{ id: 'jobs', to: '/jobs', icon: 'briefcase', labelKey: 'nav.jobs', order: 10 }],
  popular: { kinds: ['job'], titleKey: 'home.popular', moreTo: '/jobs', newTo: '/jobs/new' },
  post: { to: '/jobs/new', icon: '💼', labelKey: 'kind.job', order: 10 },
})
