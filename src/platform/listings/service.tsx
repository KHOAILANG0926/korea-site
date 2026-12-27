// 등록물 서비스(일자리·생활·장터 등) 블록을 선언만으로 만든다: 종류·글자·바로가기만 적으면
// 목록·등록·상세 화면, 통합 검색, 통합 등록 입구가 자동으로 붙는다(서비스마다 같은 코드를 다시 쓰지 않는다).
import { lazyRetry } from '../ui/lazyRetry'
import type { BlockDef, BlockKind } from '../blocks'
import type { TextKey } from '../i18n'
import { fold } from '../data/searchText'
import { KR_REGIONS } from './regions'
import './wageMessages'

const Board = lazyRetry(() => import('./ListingBoard'))
const Form = lazyRetry(() => import('./ListingForm'))
const Detail = lazyRetry(() => import('./ListingDetail'))
const Applied = lazyRetry(() => import('./Applications').then((m) => ({ default: m.AppliedPage })))
const Hiring = lazyRetry(() => import('./Applications').then((m) => ({ default: m.HiringPage })))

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
    post: def.post ?? [{ to: `/${def.path}/new`, icon: def.icon, labelKey: kinds[0].labelKey, order: 100 }],
    // 추가 조건(AI 검색): 종류는 DB에서, 지역(글자 포함)·선택 칸(값 일치)은 받은 목록에서 거른다
    search: async (repo, q, o) => {
      const ks = o?.kinds?.length ? ids.filter((i) => o.kinds!.includes(i)) : ids; const city = (o?.city ?? []).map(fold); const attrs = Object.entries(o?.attrs ?? {})
      return (await repo.listings({ kinds: ks, query: q, city: KR_REGIONS.find((r) => o?.city?.length === 1 && r === o.city[0]) }))
        .filter((l) => (!city.length || city.some((c) => fold(l.city ?? '').includes(c))) && attrs.every(([k, v]) => String(l.attrs?.[k] ?? '') === v))
        .map((l) => ({ id: l.id, title: l.title, subtitle: l.city, to: `/${def.path}/${l.id}`, kind: l.kind }))
    },
    // key: 서비스마다 화면을 새로 연다. 없으면 방·숙소에서 일자리로 넘어갈 때 앞 화면이 고른 종류(방)가 남아 일자리가 0건으로 보인다(대표 2026-12-27).
    routes: [
      { path: '', element: <Board key={def.id} kinds={ids} basePath={def.path} titleKey={titleKey} variant={variant} /> },
      { path: 'new', element: <Form key={def.id} kinds={ids} basePath={def.path} /> },
      // 간편 지원을 받는 종류가 있으면 지원 현황(지원자)·채용 관리(작성자) 화면이 붙는다
      ...(kinds.some((k) => k.apply) ? [{ path: 'applied', element: <Applied key={def.id} basePath={def.path} /> }, { path: 'hiring', element: <Hiring key={def.id} basePath={def.path} kinds={kinds.filter((k) => k.apply).map((k) => k.id)} /> }] : []),
      { path: ':id', element: <Detail key={def.id} basePath={def.path} variant={variant} /> },
    ],
  }
}
