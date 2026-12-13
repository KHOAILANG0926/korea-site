// 등록물 서비스(일자리·생활·장터 등) 블록을 선언만으로 만든다: 종류·글자·바로가기만 적으면
// 목록·등록·상세 화면, 통합 검색, 통합 등록 입구가 자동으로 붙는다(서비스마다 같은 코드를 다시 쓰지 않는다).
import { lazyRetry } from '../ui/lazyRetry'
import type { BlockDef, BlockKind } from '../blocks'
import type { TextKey } from '../i18n'
import './wageMessages'

const Board = lazyRetry(() => import('./ListingBoard'))
const Form = lazyRetry(() => import('./ListingForm'))
const Detail = lazyRetry(() => import('./ListingDetail'))

export interface ListingServiceDef extends Omit<BlockDef, 'routes' | 'search' | 'kinds' | 'labelKey'> {
  labelKey: BlockDef['labelKey']
  kinds: BlockKind[]
  titleKey: TextKey
  noteKey?: TextKey
  /** 'job' = 알바몬식 목록(지도 기본 + 카드) */
  variant?: 'job'
}

export function listingService(def: ListingServiceDef): BlockDef {
  const { titleKey, noteKey: _n, variant, kinds, ...rest } = def
  const ids = kinds.map((k) => k.id)
  return {
    ...rest, kinds,
    post: def.post ?? { to: `/${def.path}/new`, icon: def.icon, labelKey: kinds[0].labelKey, order: 100 },
    search: async (repo, q) => (await repo.listings({ kinds: ids, query: q })).map((l) => ({ id: l.id, title: l.title, subtitle: l.city, to: `/${def.path}/${l.id}` })),
    routes: [
      { path: '', element: <Board kinds={ids} basePath={def.path} titleKey={titleKey} variant={variant} /> },
      { path: 'new', element: <Form kinds={ids} basePath={def.path} /> },
      { path: ':id', element: <Detail basePath={def.path} /> },
    ],
  }
}
