// 일자리 목록·상세가 같이 쓰는 읽기: 직무 종류(대표 그림 칸)와 원문 '항목: 값' 줄.
// 화면만 위한 읽기다 — 공개 판정·저장 값은 바꾸지 않는다.
import type { Listing } from '../data/types'

/** 직무 종류: 대표 그림 칸에 쓴다. 앞에 있는 것이 먼저(용접이 생산보다, 식당이 판매보다 먼저). */
export const JOB_CATEGORIES = [
  { id: 'weld', icon: '🔥', re: /용접|제관|배관/ },
  { id: 'build', icon: '🏗️', re: /건설|건축|철근|목수|형틀|타일|미장|비계|토목|조적|도배|인테리어/ },
  { id: 'farm', icon: '🌾', re: /농업|농장|농작|축산|양돈|양계|낙농|비닐하우스|과수|원예|버섯|재배/ },
  { id: 'fish', icon: '🐟', re: /어선|어업|양식|수산|선원|어촌/ },
  { id: 'food', icon: '🍳', re: /음식|주방|조리|식당|요리|서빙|카페|제빵|외식/ },
  { id: 'care', icon: '🤝', re: /요양|간병|돌봄|보육/ },
  { id: 'clean', icon: '🧹', re: /청소|미화|세탁|세척/ },
  { id: 'logistics', icon: '🚚', re: /물류|택배|상하차|배송|배달|운전|지게차|창고|운송|화물/ },
  { id: 'factory', icon: '🏭', re: /생산|제조|조립|가공|기계|조작|포장|검사|사출|도장|주조|공장|라인|프레스|금속|봉제/ },
] as const
export type JobCategory = (typeof JOB_CATEGORIES)[number]['id'] | 'other'

export function jobCategory(l: Pick<Listing, 'title' | 'attrs'>): { id: JobCategory; icon: string } {
  const ex = (l.attrs?.extracted ?? {}) as { job?: unknown }
  const text = `${typeof ex.job === 'string' ? ex.job : ''} ${l.title}`
  const c = JOB_CATEGORIES.find((x) => x.re.test(text))
  return c ? { id: c.id, icon: c.icon } : { id: 'other', icon: '💼' }
}

/** 회사 이름: 등록 때 읽은 칸(attrs.company)만. 없으면 빈 글자(지어내지 않음). */
export const companyOf = (l: Pick<Listing, 'attrs'>): string => (typeof l.attrs?.company === 'string' ? l.attrs.company : '')

/** 원문의 '항목: 값' 줄과 '[묶음]' 아래 줄들. 같은 항목이 두 번 나오면 처음 것. */
export function jobFacts(desc: string): Record<string, string> {
  const out: Record<string, string> = {}; let group = ''; const lines = desc.split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim(); if (!line) continue
    const g = line.match(/^\[([^\]]{1,20})\]$/)
    if (g) { group = g[1].trim(); continue }
    const m = line.match(/^([가-힣A-Za-z ]{2,12}):\s*(.+)$/)
    if (m) { group = ''; const k = m[1].trim(); if (!(k in out)) out[k] = m[2].trim(); continue }
    if (group) out[`[${group}]`] = out[`[${group}]`] ? `${out[`[${group}]`]}\n${line}` : line
  }
  return out
}
