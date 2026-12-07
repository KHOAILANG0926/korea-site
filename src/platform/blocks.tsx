// 블록(서비스) 계약. 각 서비스(blocks/*)는 이 모양 하나만 내보내고, app/registry.ts가 모아서 쓴다.
// 새 서비스 추가 = blocks/<이름>/ 폴더 + registry에 한 줄. 다른 곳은 고치지 않는다.
import { createContext, useContext, type ReactNode } from 'react'
import type { Repo } from './data/repo'
import type { MsgKey } from './i18n'

export interface SearchHit { id: string; title: string; subtitle?: string; to: string }
export interface BlockRoute { path: string; element: ReactNode }
export interface BlockDef {
  id: string
  /** 최상위 주소(앞 슬래시 없이). 예: 'jobs' */
  path: string
  labelKey: MsgKey
  icon: string
  /** 아래 탭에 표시 */
  tab?: boolean
  /** 통합 검색에 내 결과를 내는 함수(선택) */
  search?: (repo: Repo, query: string) => Promise<SearchHit[]>
  /** path 아래의 하위 주소와 화면(화면은 lazy로 따로 불러온다) */
  routes: BlockRoute[]
}

const BlocksContext = createContext<BlockDef[]>([])
export const BlocksProvider = ({ blocks, children }: { blocks: BlockDef[]; children: ReactNode }) => <BlocksContext.Provider value={blocks}>{children}</BlocksContext.Provider>
export const useBlocks = () => useContext(BlocksContext)
