import { listingService } from '../../platform/listings/service'
import { isPartTime } from '../../platform/listings/jobInfo'
import { messages } from './messages'
import { jobPhoto } from './jobPhoto'

export const jobsBlock = listingService({
  id: 'jobs', path: 'jobs', labelKey: 'nav.jobs', icon: '💼', messages, titleKey: 'jobs.title', variant: 'job',
  kinds: [{ id: 'job', labelKey: 'kind.job', chatKind: 'job', apply: true, photo: jobPhoto, fields: [
    { key: 'visa', labelKey: 'jobs.visa' }, { key: 'korean', labelKey: 'jobs.korean' },
    { key: 'employ', labelKey: 'jobs.employ', type: 'select', options: ['part', 'full'] }, { key: 'dorm', labelKey: 'jobs.dorm' }, { key: 'hours', labelKey: 'jobs.hours' },
    // 급여 숫자+단위: 원래 급여와 베트남 동 환산을 함께 보인다(platform/listings/wage)
    { key: 'wage', labelKey: 'wage.label', type: 'number' }, { key: 'wageUnit', labelKey: 'wage.unit', type: 'select', options: ['hour', 'day', 'month', 'year'] },
  ] }],
  shortcuts: [{ id: 'jobs', to: '/jobs', icon: 'briefcase', labelKey: 'nav.jobs', order: 10,
    pc: { order: 10, links: [{ to: '/jobs', labelKey: 'common.all', count: { kind: 'job' } }, { to: '/jobs?type=part', labelKey: 'jobd.part', count: { kind: 'job', only: isPartTime } }] } }],
  popular: { kinds: ['job'], titleKey: 'home.popular', moreTo: '/jobs', newTo: '/jobs/new' },
  post: [{ to: '/jobs/new', icon: '💼', labelKey: 'kind.job', order: 10 }],
})
