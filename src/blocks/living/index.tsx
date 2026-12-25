import { listingService } from '../../platform/listings/service'
import { messages } from './messages'

export const livingBlock = listingService({
  id: 'living', path: 'living', labelKey: 'nav.living', icon: '🏠', messages, titleKey: 'living.title', noteKey: 'living.note',
  kinds: [
    { id: 'room', labelKey: 'kind.room', newKey: 'living.newRoom', fields: [{ key: 'roomType', labelKey: 'living.roomType', type: 'select', options: ['one', 'two', 'gosiwon', 'share'] }, { key: 'deal', labelKey: 'living.deal', type: 'select', options: ['monthly', 'jeonse'] }, { key: 'deposit', labelKey: 'living.deposit', type: 'number' }, { key: 'rent', labelKey: 'living.rent', type: 'number' }, { key: 'fee', labelKey: 'living.fee', type: 'number' }, { key: 'size', labelKey: 'living.size', type: 'number' }, { key: 'floor', labelKey: 'living.floor' }, { key: 'from', labelKey: 'living.from' }] },
    { id: 'used', labelKey: 'kind.used', newKey: 'living.newUsed', fields: [{ key: 'condition', labelKey: 'living.condition' }] },
    { id: 'shop', labelKey: 'kind.shop', newKey: 'living.newShop', fields: [{ key: 'category', labelKey: 'living.category' }] },
  ],
  shortcuts: [
    { id: 'living', to: '/living', icon: 'home', labelKey: 'nav.living', order: 20 },
    { id: 'used', to: '/living?kind=used', icon: 'bag', labelKey: 'kind.used', order: 30 },
    { id: 'room', to: '/living?kind=room', icon: 'bed', labelKey: 'kind.room', order: 40 },
  ],
  picks: [
    { id: 'shop', kind: 'shop', to: '/living?kind=shop', icon: 'bag', labelKey: 'home.recShop', subKey: 'home.recShopSub', newTo: '/living/new?kind=shop', tone: 'shop', order: 10 },
    { id: 'room', kind: 'room', to: '/living?kind=room', icon: 'home', labelKey: 'home.recRoom', subKey: 'home.recRoomSub', newTo: '/living/new?kind=room', tone: 'room', order: 20 },
  ],
  post: [
    { to: '/living/new?kind=used', icon: '🛍️', labelKey: 'kind.used', order: 20 },
    { to: '/living/new?kind=room', icon: '🏠', labelKey: 'kind.room', order: 30 },
    { to: '/living/new?kind=shop', icon: '🏪', labelKey: 'kind.shop', order: 40 },
  ],
})
