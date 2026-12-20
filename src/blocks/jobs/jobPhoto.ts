import type { Listing } from '../../platform/data/types'

/** 사진 없는 일자리 글의 대신 사진: 직종(고용24 공식 직종 이름 attrs.extracted.job, 없으면 제목)으로 고른다.
 *  위에서부터 처음 맞는 줄을 쓴다(사무·기술직을 먼저 봐서 '생산관리 사무원'이 공장 사진을 받지 않게).
 *  사진이 둘 이상이면 글 번호로 하나를 정해 같은 글은 늘 같은 사진이다. 맞는 줄이 없으면 null(사진 칸은 기존 글자 표시).
 *  사진 출처: public/photos/jobs/SOURCES.md */
const RULES: { words: RegExp; photos: string[] }[] = [
  // 아직 맞는 사진이 없는 직종(요양·돌봄·운전·설치정비 등, photos: [])은 다른 사진을 대신 쓰지 않는다
  { words: /요양|간병|돌봄|활동보조|생활지도/, photos: [] },
  { words: /간호/, photos: ['nurse'] },
  { words: /운전원|운전기사|배송|택배|집배원|설치|정비원|수리원/, photos: [] },
  { words: /사무원|사무|회계|경리|총무|자료 입력|기술자|연구원|제도사|캐드|영업|판매원/, photos: ['office'] },
  { words: /청소|미화/, photos: ['cleaning'] },
  { words: /주방 보조|설거지/, photos: ['kitchen-assist'] },
  { words: /조리|요리|주방/, photos: ['cook'] },
  { words: /용접/, photos: ['welding'] },
  { words: /선반|CNC|MCT|밀링|가공기|금속 가공|기계 부품|기계 조립/, photos: ['machining'] },
  { words: /플라스틱|사출/, photos: ['plastic'] },
  { words: /식품|음식료품/, photos: ['food-factory'] },
  { words: /지게차/, photos: ['forklift'] },
  { words: /창고|물류|자재|검수/, photos: ['warehouse'] },
  { words: /제조|생산|조립|포장|조작원|단순 종사원|공장/, photos: ['factory', 'packing', 'sorting'] },
]

const jobName = (l: Listing): string => {
  const ex = (l.attrs?.extracted ?? null) as { job?: unknown } | null
  return typeof ex?.job === 'string' ? ex.job : ''
}
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

export function jobPhoto(l: Listing): string | null {
  for (const text of [jobName(l), l.title]) {
    // 괄호 안(일하는 곳 예시: '건물 청소원(…사무실,병원…)')은 직종이 아니라서 보지 않는다
    const name = text.replace(/\([^)]*\)/g, ' ')
    if (!name.trim()) continue
    const rule = RULES.find((r) => r.words.test(name))
    if (rule) return rule.photos.length ? `/photos/jobs/${rule.photos[hash(l.id) % rule.photos.length]}.webp` : null
  }
  return null
}
