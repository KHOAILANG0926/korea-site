import type { Listing } from '../data/types'
import { jobFacts } from './jobInfo'
import manifest from './jobPhotos.json'

/** 직무 장면(대표 2026-12-15): 공고의 공식 직종명(고용24 '모집 직종' 칸)을 먼저, 없으면 제목으로 장면을 고른다.
 *  JOBI cardPhoto와 같은 순서 — 세부 장면 → 같은 묶음(group) 일반 → 없으면 사진 없음(아이콘). 위에서부터 먼저 맞는 것.
 *  청소원(…공장 등)·납품 운전원(납품영업 포함)·생산관리 사무처럼 직종명에 다른 장면 낱말이 섞인 직종을 위에 둔다. */
export const PHOTO_SCENES = [
  { id: 'cleaning', group: 'clean', re: /청소|미화|환경미화/ },
  { id: 'delivery', group: 'logistics', re: /운전|배송|배달|납품|집배|택배|화물/ },
  { id: 'security', group: 'service', re: /경비|경호|보안/ },
  { id: 'office_factory', group: 'office', re: /(생산|품질)\s*(및\s*품질)?\s*관리\s*(사무|직)|품질\s*(팀|관리자)|공무\s*직원/ },
  { id: 'engineer', group: 'office', re: /기술자|연구원|엔지니어|제도사|캐드|설계|안전\s*관리|개발자/ },
  { id: 'sales', group: 'office', re: /영업|판매원|특판/ },
  { id: 'office_admin', group: 'office', re: /사무원|사무\s*보조|경리|회계|총무|전산|일반직/ },
  { id: 'social_work', group: 'care', re: /사회복지사|상담|재활사|생활지도원|재활교사/ },
  { id: 'nurse_aide', group: 'care', re: /간호/ },
  { id: 'childcare', group: 'care', re: /보육|어린이집|유치원/ },
  { id: 'care_home', group: 'care', re: /재가|방문\s*요양/ },
  { id: 'care_facility', group: 'care', re: /요양|간병|돌봄|데이케어|주간보호/ },
  { id: 'kitchen', group: 'food', re: /조리|주방|요리|급식/ },
  { id: 'food_factory', group: 'factory', re: /식품|베이커리|제빵/ },
  { id: 'weld_cast', group: 'factory', re: /용접|제관|주물|주조/ },
  { id: 'cnc', group: 'factory', re: /CNC|선반|공작기계|MCT|머시닝/i },
  { id: 'facility', group: 'factory', re: /설비|보일러|시설관리|전기기기|설치·정비/ },
  { id: 'factory_machine', group: 'factory', re: /생산기\s*조작|사출|가공\s*장치|기계\s*조작|쇼트/ },
  { id: 'factory_line', group: 'factory', re: /생산|제조|조립|포장|가공|공장/ },
  { id: 'warehouse', group: 'logistics', re: /창고|물류|상하차|자재/ },
] as const
export type PhotoScene = (typeof PHOTO_SCENES)[number]['id']

/** 사진 목록 한 줄. kind = photo(실제 촬영 참고 사진)·ai(제작 그림). 출처·이용 조건은 지우지 않는다. */
export interface JobPhotoEntry { id: string; scene: string; file: string; kind: 'photo' | 'ai'; source: string }
const IMAGES = (manifest as { images: JobPhotoEntry[] }).images

export function photoScene(l: Pick<Listing, 'title' | 'desc'>): PhotoScene | null {
  const job = jobFacts(l.desc ?? '')['모집 직종'] ?? ''
  for (const text of [job, l.title]) { const s = text && PHOTO_SCENES.find((x) => x.re.test(text)); if (s) return s.id }
  return null
}

/** 공고 번호로 정해지는 수(같은 공고는 늘 같은 사진 — 사진 목록이 그대로인 동안). */
const seedOf = (id: string) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) }

/** 대표 사진: ① 공고에 실은 사업장 사진(workplace) → ② 직무 참고 사진(reference: 같은 장면 → 같은 묶음 일반(scene=묶음 id)) → 없으면 null(사진 자리만).
 *  사업장 사진과 참고 사진은 화면에서 이름표로 구분한다(참고 사진을 실제 사업장으로 보이게 하지 않음). */
export function jobPhoto(l: Pick<Listing, 'id' | 'title' | 'desc' | 'imageUrl'>, images: JobPhotoEntry[] = IMAGES):
  { kind: 'workplace'; src: string } | { kind: 'reference'; src: string | null; scene: PhotoScene | null; ai: boolean } {
  if (l.imageUrl) return { kind: 'workplace', src: l.imageUrl }
  const scene = photoScene(l)
  const group = scene ? PHOTO_SCENES.find((x) => x.id === scene)!.group : null
  let list = scene ? images.filter((m) => m.scene === scene) : []
  if (!list.length && group) list = images.filter((m) => m.scene === group)
  const pick = list.length ? list[seedOf(l.id) % list.length] : null
  return { kind: 'reference', src: pick?.file ?? null, scene, ai: pick?.kind === 'ai' }
}
