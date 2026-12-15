import type { Listing } from '../data/types'
import { jobFacts } from './jobInfo'
import manifest from './jobPhotos.json'

/** 사진 분류(대표 2026-12-15): 고용24 공식 직종 코드(6자리, attrs.extracted.job_code)를 먼저 — 가장 긴 앞자리가 맞는 분류. 코드가 없으면 공식 세부 직종명('모집 직종' 칸), 그것도 없으면 제목.
 *  같은 직종이라도 작업 환경이 다르면 장면을 나눈다(env): 6자리 코드 → 제목·회사명 낱말 순. 직종명으로는 공식 세부 직종에 해당하는 환경(codes가 있는 것)만 — '건물 청소원(…아파트…병원…)'처럼 직종명에 나열된 낱말로 환경을 고르지 않는다. 본문은 보지 않는다(본문의 다른 낱말로 잘못 고르지 않게 — JOBI 2026-11-11 교훈).
 *  장면 번호 = '분류코드-환경'(예: 5501-home). 사진 고르기 = 장면 → 분류 일반 → 묶음(group) 일반 — JOBI cardPhoto와 같은 단계.
 *  표는 위에서부터 이름을 맞춰 보므로, 직종명에 다른 분류 낱말이 섞인 직종(생산관리 사무원·청소원 '…공장 등')을 위에 둔다. */
interface Env { id: string; codes?: string[]; re?: RegExp }
interface OccClass { cls: string; group: string; codes: string[]; name: RegExp; envs?: Env[]; base?: string }
export const OCC_CLASSES: OccClass[] = [
  { cls: '0285', group: 'office', codes: ['0285'], name: /생산.*관리\s*사무|품질\s*관리\s*사무|품질\s*(팀|관리자)/, envs: [{ id: 'site', codes: ['028507'], re: /건설|토목|공사/ }], base: 'plant' },
  { cls: '5611', group: 'clean', codes: ['5611'], name: /청소원|미화/, envs: [{ id: 'apt', re: /아파트|단지/ }, { id: 'hosp', re: /병원|의원|내과|치과|한의원/ }, { id: 'plant', re: /공장|바이오|제약|산단/ }], base: 'bldg' },
  { cls: '5501', group: 'care', codes: ['5501'], name: /요양보호사|간병/, envs: [{ id: 'home', codes: ['550102'], re: /재가|방문\s*요양/ }, { id: 'daycare', re: /데이케어|주간\s*(보호|담당)/ }], base: 'facility' },
  { cls: '2321', group: 'care', codes: ['2321'], name: /보육\s*교사|어린이집/ },
  { cls: '2311', group: 'care', codes: ['2311'], name: /사회복지사/ },
  { cls: '2329', group: 'care', codes: ['2329', '3068'], name: /생활지도원|재활사|재활\s*교사/ },
  { cls: '3075', group: 'care', codes: ['3075'], name: /간호\s*조무/, envs: [{ id: 'ward', re: /병동|입원/ }], base: 'clinic' },
  { cls: '53', group: 'food', codes: ['53'], name: /조리|주방|요리|급식/, envs: [{ id: 'inst', re: /요양|복지|시설|실버|케어|급식|병원|어린이집/ }], base: 'rest' },
  { cls: '5419', group: 'service', codes: ['541'], name: /경비|경호|보안/ },
  { cls: '027', group: 'office', codes: ['027'], name: /회계|경리/ },
  { cls: '0284', group: 'office', codes: ['0284'], name: /창고\s*관리|자재\s*검수/ },
  { cls: '6121', group: 'office', codes: ['6121', '0262'], name: /영업/ },
  { cls: '02', group: 'office', codes: ['02', '4205', '6154'], name: /사무원|사무\s*보조|전산|판매원|일반직/ },
  { cls: '1591', group: 'eng', codes: ['1591'], name: /제도사|캐드|CAD/i },
  { cls: '1403', group: 'eng', codes: ['14'], name: /토목|시공\s*기술자/ },
  { cls: '15', group: 'eng', codes: ['15'], name: /기술자|연구원|엔지니어|개발자/, envs: [{ id: 'lab', codes: ['1511', '1551', '1552', '1553'], re: /연구|개발/ }] },
  { cls: '62', group: 'logistics', codes: ['62'], name: /운전원|배송|배달|택배|화물|집배/, envs: [{ id: 'postal', codes: ['6243'], re: /집배|우체국|우편/ }] },
  { cls: '8132', group: 'factory', codes: ['8131', '8132'], name: /공작\s*기계|CNC|선반|MCT|머시닝/i },
  { cls: '8241', group: 'factory', codes: ['824'], name: /용접/ },
  { cls: '81', group: 'factory', codes: ['81', '831'], name: /설치.*정비|보일러/ },
  { cls: '8162', group: 'factory', codes: ['816'], name: /조립원/ },
  { cls: '85', group: 'factory', codes: ['85'], name: /화학|플라스틱|사출|고무/ },
  { cls: '8900', group: 'factory', codes: ['89'], name: /단순\s*종사원|생산직|제조|포장/, envs: [{ id: 'food', codes: ['890006'], re: /식품/ }, { id: 'metal', re: /금속|자동차|부품|주물|주조|알루미늄/ }] },
  { cls: '82', group: 'factory', codes: ['82'], name: /금속|주조|도장|단조/ },
]
export const PHOTO_GROUPS = ['care', 'food', 'clean', 'service', 'office', 'eng', 'logistics', 'factory'] as const

/** 사진 목록 한 줄. id = 고유 파일 이름(확장자 뺀 것), scene = 분류 번호(장면·분류·묶음 중 하나), shot = 찍을 장면 설명.
 *  batch = 제작 차수(init-2026-12 = 초기 제작분), status = planned(제작 전 — 화면에 쓰지 않음)·ready(파일 있음).
 *  kind = photo(실제 촬영 참고 사진)·ai(제작 그림), source = 출처·이용 조건(지우지 않음). 사진을 더하면 줄만 늘린다(기존 배정 방식 그대로). */
export interface JobPhotoEntry { id: string; scene: string; file: string; shot?: string; batch?: string; status?: 'planned' | 'ready'; kind: 'photo' | 'ai' | null; source: string }
const IMAGES = (manifest as { images: JobPhotoEntry[] }).images

type PhotoListing = Pick<Listing, 'title' | 'desc'> & { attrs?: Record<string, unknown> }
const codeOf = (l: PhotoListing): string => { const c = (l.attrs?.extracted as { job_code?: unknown } | undefined)?.job_code; return typeof c === 'string' && /^\d{6}$/.test(c) ? c : '' }
const longest = (codes: string[], code: string) => Math.max(0, ...codes.filter((c) => code.startsWith(c)).map((c) => c.length))

/** 공고 → { 장면 번호, 분류, 묶음 }. 분류를 못 정하면 null. */
export function photoScene(l: PhotoListing): { id: string; cls: string; group: string } | null {
  const f = jobFacts(l.desc ?? ''); const code = codeOf(l); const job = f['모집 직종'] ?? ''
  let c: OccClass | undefined
  if (code) c = OCC_CLASSES.reduce<OccClass | undefined>((best, x) => (longest(x.codes, code) > (best ? longest(best.codes, code) : 0) ? x : best), undefined)
  for (const text of [job, l.title]) if (!c && text) c = OCC_CLASSES.find((x) => x.name.test(text))
  if (!c) return null
  const words = `${l.title} ${f['회사명'] ?? ''} ${typeof l.attrs?.company === 'string' ? l.attrs.company : ''}`
  const env = c.envs?.find((e) => (code && e.codes?.some((x) => code.startsWith(x))) || (e.re && (e.re.test(words) || (!code && !!e.codes && e.re.test(job)))))?.id ?? c.base
  return { id: env ? `${c.cls}-${env}` : c.cls, cls: c.cls, group: c.group }
}

/** 공고 번호로 정해지는 수(같은 공고는 늘 같은 사진 — 사진 목록이 그대로인 동안). */
const seedOf = (id: string) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) }

/** 대표 사진: ① 공고에 실은 사업장 사진(workplace) → ② 직무 참고 사진(reference: 장면 → 분류 일반 → 묶음 일반, 제작 끝난(ready) 사진만) → 없으면 null(사진 자리만).
 *  사업장 사진과 참고 사진은 화면에서 이름표로 구분한다(참고 사진을 실제 사업장으로 보이게 하지 않음). */
export function jobPhoto(l: PhotoListing & Pick<Listing, 'id' | 'imageUrl'>, images: JobPhotoEntry[] = IMAGES):
  { kind: 'workplace'; src: string } | { kind: 'reference'; src: string | null; scene: string | null; ai: boolean } {
  if (l.imageUrl) return { kind: 'workplace', src: l.imageUrl }
  const sc = photoScene(l); const ready = images.filter((m) => m.status !== 'planned')
  let list: JobPhotoEntry[] = []
  for (const k of sc ? [sc.id, sc.cls, sc.group] : []) { list = ready.filter((m) => m.scene === k); if (list.length) break }
  const pick = list.length ? list[seedOf(l.id) % list.length] : null
  return { kind: 'reference', src: pick?.file ?? null, scene: sc?.id ?? null, ai: pick?.kind === 'ai' }
}
