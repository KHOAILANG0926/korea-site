import { listingService } from '../../platform/listings/service'
import { messages } from './messages'

export const livingBlock = listingService({
  id: 'living', path: 'living', labelKey: 'nav.living', icon: '🏠', messages, titleKey: 'living.title', noteKey: 'living.note',
  kinds: [
    { id: 'room', labelKey: 'kind.room', fields: [{ key: 'deposit', labelKey: 'living.deposit' }, { key: 'roomType', labelKey: 'living.roomType' }, { key: 'from', labelKey: 'living.from' }] },
    { id: 'used', labelKey: 'kind.used', fields: [{ key: 'condition', labelKey: 'living.condition' }] },
    { id: 'shop', labelKey: 'kind.shop', fields: [{ key: 'category', labelKey: 'living.category' }] },
  ],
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
})
