// 블록(서비스) 계약. 각 서비스(blocks/*)는 이 모양 하나만 내보내고, app/registry.ts가 모아서 쓴다.
// 새 서비스 추가 = blocks/<이름>/ 폴더 + registry에 한 줄. 메인 바로가기·등록 선택·등록물 종류·글자·검색은
// 모두 이 계약으로 블록이 스스로 내놓는다(다른 블록·platform 파일을 고치지 않는다).
import { createContext, useCallback, useContext, type ReactNode } from 'react'
import type { Repo } from './data/repo'
import type { Listing } from './data/types'
import type { Lang, MsgKey } from './i18n'
import type { IconName } from './ui/icons'

/** kind: 등록물이면 종류(일자리 제목은 화면이 자기 언어로 바꿔 보인다) */
export interface SearchHit { id: string; title: string; subtitle?: string; to: string; kind?: string }
/** 통합 검색의 추가 조건(메인 AI 검색이 알아낸 조건 — src/platform/search/intent.ts). 등록물 서비스만 쓰고, 다른 서비스는 무시한다. */
export interface SearchOpts { kinds?: string[]; city?: string[]; attrs?: Record<string, string> }
export interface BlockRoute { path: string; element: ReactNode }
/** 서비스별 추가 입력 칸(공통 칸 + 서비스별 칸). 값은 등록물의 attrs에 저장되고 상세에 그대로 보인다. */
/** 추가 칸. select는 options 중 하나(화면 글자 = `${labelKey}.${option}`). */
export interface KindField { key: string; labelKey: string; type?: 'text' | 'number' | 'select'; options?: readonly string[] }
/** 이 블록이 소유하는 등록물 종류. 등록물 주소·종류 이름·문의 대화 종류·추가 칸을 여기서 정한다. */
export interface BlockKind { id: string; labelKey: string; chatKind?: 'job' | 'trade'; fields?: KindField[]; /** 간편 지원을 받는 종류(직접 등록 글만 — 수집 글은 지원 대상 아님) */ apply?: boolean; /** 사진 없는 글의 대신 사진(종류가 직접 고름, 없으면 null) */ photo?: (l: Listing) => string | null }
/** 메인 화면 바로가기 한 칸. order가 작은 것부터 앞 4칸을 쓴다. */
export interface ShortcutDef { id: string; to: string; icon: IconName; labelKey: string; order: number; /** PC 메인 메뉴 칸: 자리(order)와 바로 들어가는 글자 */ pc?: { order: number; links: ShortcutLink[] } }
/** count를 주면 그 종류(kind) 등록물 가운데 맞는 개수를 글자 옆에 보인다. */
export interface ShortcutLink { to: string; labelKey: string; count?: { kind: string; only?: (l: Listing) => boolean } }
/** 메인 '오늘의 추천' 카드: 해당 종류 최신 등록물을 보여 주고, 없으면 등록 안내. */
export interface PickDef { id: string; kind: string; to: string; icon: IconName; labelKey: string; subKey: string; newTo: string; tone: 'shop' | 'room'; order: number }
export interface PostEntry { to: string; icon: string; labelKey: string; order: number }
export type BlockMessages = Partial<Record<Lang, Record<string, string>>>

export interface BlockDef {
  id: string
  /** 최상위 주소(앞 슬래시 없이). 예: 'jobs' */
  path: string
  labelKey: MsgKey
  icon: string
  /** 통합 검색에 내 결과를 내는 함수(선택) */
  search?: (repo: Repo, query: string, opts?: SearchOpts) => Promise<SearchHit[]>
  /** path 아래의 하위 주소와 화면(화면은 lazy로 따로 불러온다) */
  routes: BlockRoute[]
  /** 이 블록이 소유하는 등록물 종류(선택). 상세·관심·내 글의 이동 주소를 platform이 여기서 찾는다. */
  kinds?: BlockKind[]
  /** 이 블록의 글자(선택). 블록 안에서 쓰는 글자 칸은 platform 글자 파일이 아니라 여기에 둔다. */
  messages?: BlockMessages
  shortcuts?: ShortcutDef[]
  /** 메인 '지금 인기 있는' 영역에 이 종류의 등록물을 낸다(선택). */
  popular?: { kinds: string[]; titleKey: string; moreTo: string; newTo: string }
  picks?: PickDef[]
  /** 통합 등록 화면에 보이는 입구(선택). 메인의 구분과 같은 이름으로 종류마다 하나 */
  post?: PostEntry[]
}

const BlocksContext = createContext<BlockDef[]>([])
export const BlocksProvider = ({ blocks, children }: { blocks: BlockDef[]; children: ReactNode }) => <BlocksContext.Provider value={blocks}>{children}</BlocksContext.Provider>
export const useBlocks = () => useContext(BlocksContext)

// ── 블록 계약에서 뽑아 쓰는 순수 함수(화면 없이 시험 가능) ──
export const kindOwner = (blocks: BlockDef[], kind: string) => blocks.find((b) => b.kinds?.some((k) => k.id === kind))
export const kindDef = (blocks: BlockDef[], kind: string) => kindOwner(blocks, kind)?.kinds?.find((k) => k.id === kind)
/** 등록물 상세 주소. 종류를 소유한 블록의 주소를 따른다(없으면 홈). */
export const listingPathIn = (blocks: BlockDef[], l: Pick<Listing, 'id' | 'kind'>) => { const b = kindOwner(blocks, l.kind); return b ? `/${b.path}/${l.id}` : '/' }
export const shortcutsOf = (blocks: BlockDef[], max = 4) => blocks.flatMap((b) => b.shortcuts ?? []).sort((a, b) => a.order - b.order).slice(0, max)
export const picksOf = (blocks: BlockDef[], max = 2) => blocks.flatMap((b) => b.picks ?? []).sort((a, b) => a.order - b.order).slice(0, max)
export const popularsOf = (blocks: BlockDef[]) => blocks.flatMap((b) => (b.popular ? [b.popular] : []))
export const postEntriesOf = (blocks: BlockDef[]) => blocks.flatMap((b) => b.post ?? []).sort((a, b) => a.order - b.order)

export function useListingPath() { const blocks = useBlocks(); return useCallback((l: Pick<Listing, 'id' | 'kind'>) => listingPathIn(blocks, l), [blocks]) }
export function useKindDef() { const blocks = useBlocks(); return useCallback((kind: string) => kindDef(blocks, kind), [blocks]) }
/** 등록물에 보일 사진: 올린 사진 → 종류가 고른 대신 사진 → 없음. 목록·상세·메인이 모두 이것만 쓴다. */
export function useListingImage() { const kindOf = useKindDef(); return useCallback((l: Listing): string | null => l.imageUrl || kindOf(l.kind)?.photo?.(l) || null, [kindOf]) }

/** 통합 검색: 서비스마다 따로 묻고, 실패하거나 오래 걸리는 서비스는 빼고(failed에 담아) 나머지 결과를 돌려준다.
 *  보는 사람에게 권한이 없어 못 읽는 서비스(비회원이 회원 전용 자료 — RepoError not_signed_in·forbidden)는 실패가 아니라 '결과 없음'으로 본다. */
const NO_ACCESS = ['not_signed_in', 'forbidden']
export async function searchAll(blocks: BlockDef[], repo: Repo, q: string, timeoutMs = 8000, opts?: SearchOpts) {
  const timeout = <T,>(p: Promise<T>) => new Promise<T>((res, rej) => { const id = setTimeout(() => rej(new Error('timeout')), timeoutMs); p.then((v) => { clearTimeout(id); res(v) }, (e) => { clearTimeout(id); rej(e) }) })
  // 종류를 정했으면 그 종류를 가진 서비스만 묻는다
  const targets = blocks.filter((b) => b.search && (!opts?.kinds?.length || b.kinds?.some((k) => opts.kinds!.includes(k.id))))
  const parts = await Promise.allSettled(targets.map(async (b) => ({ block: b, hits: await timeout(Promise.resolve().then(() => b.search!(repo, q, opts))) })))
  const sections: { block: BlockDef; hits: SearchHit[] }[] = []; const failed: string[] = []
  parts.forEach((x, i) => { if (x.status === 'rejected') { if (!NO_ACCESS.includes((x.reason as { code?: string })?.code ?? '')) failed.push(targets[i].id) } else if (x.value.hits.length) sections.push(x.value) })
  return { sections, failed }
}
