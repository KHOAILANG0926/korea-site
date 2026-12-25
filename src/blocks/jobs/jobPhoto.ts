import type { Listing } from '../../platform/data/types'

/** 사진 없는 일자리 글의 대신 사진: 직종으로 고른다 — 커뮤니티(Facebook 등) 글은 정해진 칸 attrs.facts.kind(api/_lib/facts.js JOB_KINDS),
 *  고용24는 공식 직종 이름 attrs.extracted.job, 둘 다 없으면 제목.
 *  위에서부터 처음 맞는 줄을 쓴다(사무·기술직을 먼저 봐서 '생산관리 사무원'이 공장 사진을 받지 않게).
 *  사진이 둘 이상이면 글 번호로 하나를 정해 같은 글은 늘 같은 사진이다. 맞는 줄이 없으면 null(사진 칸은 기존 글자 표시).
 *  사진 출처: public/photos/jobs/SOURCES.md */
// 같은 사진이 줄줄이 나오지 않게 직종마다 여러 장(대표 2026-12-24 "같은 사진이 왜 이렇게 많냐"). 첫 장은 이름에 번호 없음(kitchen-assist·cook).
const n = (name: string, count: number) => Array.from({ length: count }, (_, i) => (i === 0 && (name === 'kitchen-assist' || name === 'cook') ? name : `${name}-${i + 1}`))
const SERVING = n('serving', 15)
/** 이름난 가게(가게 이름 칸·제목에 브랜드)는 그 가게 사진을 먼저 쓴다(대표 2026-12-24 "교촌은 유명한데 사진 넣어"). 
 *  체인은 음식 사진이 아니라 체인점 사진(대표 2026-12-25 "통닭 사진 올리지 말고 체인점 사진을 올려"): 자유 이용 매장 사진 → 없으면 공식 사이트 로고(SOURCES.md). */
const BRANDS: { words: RegExp; photo: string }[] = [
  { words: /교촌|kyochon/i, photo: 'brand-kyochon' },
  { words: /노랑\s*통닭|norang\s*tongda[kc]/i, photo: 'brand-norang' },
  { words: /싸다\s*김밥|ss?ada\s*[gk]im[bp]a[pb]/i, photo: 'brand-ssada' },
  { words: /후라이드\s*참\s*잘\s*하는\s*집|후참잘|hoocham/i, photo: 'brand-hoocham' },
  { words: /미스\s*사이공|miss\s*saigon/i, photo: 'brand-misssaigon' },
  { words: /고반\s*식당|goban\s*sik\s*dang/i, photo: 'brand-goban' },
  { words: /(^|[^a-z])bhc([^a-z]|$)|비에이치씨/i, photo: 'brand-bhc' },
  // BBQ는 '고기 BBQ' 같은 일반 말과 겹치므로 가게 이름이 BBQ뿐이거나 치킨이 붙었을 때만
  { words: /^\s*bb\.?q(\s|$)|bb\.?q\s*(치킨|chicken)|비비큐/i, photo: 'brand-bbq' },
  // 알바 공고가 많은 체인을 미리 등록(대표 2026-12-25). 일반 말과 겹치는 이름(CU·subway)은 글 맨 앞이거나 뜻이 분명할 때만
  { words: /이디야|ediya/i, photo: 'brand-ediya' },
  { words: /메가\s*(mgc\s*|엠지씨\s*)?커피|mega\s*(mgc\s*)?coffee/i, photo: 'brand-mega' },
  { words: /컴포즈|compose\s*coffee/i, photo: 'brand-compose' },
  { words: /빽\s*다방|paik['’]?s?\s*(dabang|coffee)/i, photo: 'brand-paik' },
  { words: /투썸|twosome/i, photo: 'brand-twosome' },
  { words: /스타벅스|starbucks/i, photo: 'brand-starbucks' },
  { words: /파리\s*바게[뜨트]|paris\s*baguette/i, photo: 'brand-paris' },
  { words: /던킨|dunkin/i, photo: 'brand-dunkin' },
  { words: /배스킨|베스킨|baskin/i, photo: 'brand-baskin' },
  { words: /맘스\s*터치|mom['’]?s\s*touch/i, photo: 'brand-momstouch' },
  { words: /맥도날드|mc\s*donald/i, photo: 'brand-mcdonalds' },
  { words: /버거킹|burger\s*king/i, photo: 'brand-burgerking' },
  { words: /롯데리아|lotteria/i, photo: 'brand-lotteria' },
  { words: /(^|[^a-z])kfc([^a-z]|$)/i, photo: 'brand-kfc' },
  { words: /[서써]브웨이|^\s*subway(?!\s*(station|line))(\s|$)/i, photo: 'brand-subway' },
  { words: /굽네|goobne/i, photo: 'brand-goobne' },
  { words: /네네\s*치킨|nene\s*chicken/i, photo: 'brand-nene' },
  { words: /^\s*CU(\s|$)|CU\s*편의점|편의점\s*CU|(^|\s)씨유(\s|$|편의점)/, photo: 'brand-cu' },
  { words: /gs\s*25|지에스\s*25/i, photo: 'brand-gs25' },
  { words: /세븐\s*일레븐|(7|seven)[\s-]*eleven/i, photo: 'brand-seveneleven' },
  { words: /올리브\s*영|olive\s*young/i, photo: 'brand-oliveyoung' },
  { words: /쿠팡(?!\s*이츠)|coupang(?!\s*eats)/i, photo: 'brand-coupang' },
  { words: /본죽|본도시락|bon\s*juk/i, photo: 'brand-bonjuk' },
  { words: /한솥|hansot/i, photo: 'brand-hansot' },
]

const RULES: { words: RegExp; photos: string[] }[] = [
  // 아직 맞는 사진이 없는 직종(요양·돌봄·운전·설치정비 등, photos: [])은 다른 사진을 대신 쓰지 않는다
  { words: /요양|간병|돌봄|활동보조|생활지도/, photos: [] },
  { words: /간호/, photos: ['nurse'] },
  { words: /운전원|운전기사|배송|택배|집배원|설치|정비원|수리원/, photos: [] },
  // 커뮤니티 일자리 직종(JOB_KINDS)과 고용24의 식당·카페·매장·배달 직종(대표 2026-12-24 "사진 규칙이 없는 게 말이 되냐")
  { words: /홀서빙|서빙|식당 직원|음식 서비스|웨이터|웨이트리스/, photos: SERVING },
  { words: /카페|바리스타|음료/, photos: n('cafe', 5) },
  { words: /배달/, photos: ['delivery'] },
  { words: /매장 직원|매장|편의점|계산원|캐셔/, photos: ['store'] },
  { words: /사무원|사무|회계|경리|총무|자료 입력|기술자|연구원|제도사|캐드|영업|판매원/, photos: ['office'] },
  { words: /청소|미화/, photos: ['cleaning'] },
  { words: /주방 보조|설거지/, photos: n('kitchen-assist', 9) },
  { words: /조리|요리|주방/, photos: [...n('cook', 10), 'kitchen-assist-2', 'kitchen-assist-3', 'kitchen-assist-4', 'kitchen-assist-5'] },
  { words: /용접/, photos: ['welding'] },
  { words: /선반|CNC|MCT|밀링|가공기|금속 가공|기계 부품|기계 조립/, photos: ['machining'] },
  { words: /플라스틱|사출/, photos: ['plastic'] },
  { words: /식품|음식료품/, photos: ['food-factory'] },
  { words: /지게차/, photos: ['forklift'] },
  { words: /창고|물류|자재|검수/, photos: ['warehouse'] },
  { words: /제조|생산|조립|포장|조작원|단순 종사원|공장/, photos: ['factory', 'packing', 'sorting'] },
]

// '스타벅스 옆 식당'·'gần Starbucks'처럼 길 안내로 나온 이름은 그 가게 공고가 아니다
const NEARBY = /\S+\s*(옆|앞|뒤|근처|부근|건너편|맞은편)(에|의|에서)?(?=\s|$)|(gần|cạnh|đối diện|near|next to)\s+\S+(\s+\S+)?/gi
const shopTexts = (l: Listing): string[] => {
  const f = (l.attrs?.facts ?? null) as { shop?: unknown } | null
  return [typeof f?.shop === 'string' ? f.shop : '', l.title].map((t) => t.normalize('NFC').replace(NEARBY, ' '))
}
const factKind = (l: Listing): string => {
  const f = (l.attrs?.facts ?? null) as { kind?: unknown } | null
  return typeof f?.kind === 'string' ? f.kind : ''
}
const jobName = (l: Listing): string => {
  const ex = (l.attrs?.extracted ?? null) as { job?: unknown } | null
  return typeof ex?.job === 'string' ? ex.job : ''
}
// 글자를 고르게 섞는 해시(FNV-1a + 마무리 섞기). 예전 31배 해시는 id 끝 글자만 남아 같은 사진으로 몰렸다(대표 2026-12-24 "같은 사진이 10개").
const hash = (s: string) => {
  let h = 0x811c9dc5
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b); h ^= h >>> 16
  return h >>> 0
}

export function jobPhoto(l: Listing): string | null {
  const texts = shopTexts(l)
  const brand = BRANDS.find((b) => texts.some((t) => b.words.test(t)))
  if (brand) return `/photos/jobs/${brand.photo}.webp`
  for (const text of [factKind(l), jobName(l), l.title]) {
    // 괄호 안(일하는 곳 예시: '건물 청소원(…사무실,병원…)')은 직종이 아니라서 보지 않는다
    const name = text.replace(/\([^)]*\)/g, ' ')
    if (!name.trim()) continue
    const rule = RULES.find((r) => r.words.test(name))
    if (rule) return rule.photos.length ? `/photos/jobs/${rule.photos[hash(l.id) % rule.photos.length]}.webp` : null
  }
  return null
}
