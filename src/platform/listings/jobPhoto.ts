import type { Listing } from '../data/types'
import { jobFacts } from './jobInfo'
import manifest from './jobPhotos.json'

/** 사진 분류(대표 2026-12-15): 고용24 공식 직종 코드(6자리, attrs.extracted.job_code)를 먼저 — 가장 긴 앞자리가 맞는 분류. 코드가 없으면 공식 세부 직종명('모집 직종' 칸), 그것도 없으면 제목.
 *  같은 직종이라도 작업 환경이 다르면 장면을 나눈다(env): 6자리 코드 → 제목·회사명 낱말 순. 직종명으로는 공식 세부 직종에 해당하는 환경(codes가 있는 것)만 — '건물 청소원(…아파트…병원…)'처럼 직종명에 나열된 낱말로 환경을 고르지 않는다. 본문은 보지 않는다(본문의 다른 낱말로 잘못 고르지 않게 — JOBI 2026-11-11 교훈).
 *  장면 번호 = '분류코드-환경'(예: 5501-home). 사진 고르기 = 장면 → 분류 일반 → 묶음(group) 일반 — JOBI cardPhoto와 같은 단계.
 *  사진은 외국인이 실제로 할 수 있는 일(학생 알바·공장·물류·건설 보조·농축어업·청소)만 둔다(대표 2026-12-17). 요양·사무·기술 등은 분류만 남겨 다른 사진이 잘못 붙지 않게 한다(사진 없음 = 준비 중 자리).
 *  표는 위에서부터 이름을 맞춰 보므로, 직종명에 다른 분류 낱말이 섞인 직종(생산관리 사무원·청소원 '…공장 등')을 위에 둔다. */
interface Env { id: string; codes?: string[]; re?: RegExp }
interface OccClass { cls: string; group: string; codes: string[]; name: RegExp; envs?: Env[]; base?: string }
export const OCC_CLASSES: OccClass[] = [
  { cls: '0285', group: 'office', codes: ['0285'], name: /생산.*관리\s*사무|품질\s*관리\s*사무|품질\s*(팀|관리자)/, envs: [{ id: 'site', codes: ['028507'], re: /건설|토목|공사/ }], base: 'plant' },
  { cls: '5611', group: 'clean', codes: ['5611'], name: /청소원|미화|청소\s*(알바|직원|용역)|객실\s*(청소|정리)|하우스키핑|룸\s*메이드/, envs: [{ id: 'hotel', re: /호텔|모텔|리조트|객실|하우스키핑|룸\s*메이드/ }, { id: 'apt', re: /아파트|단지/ }, { id: 'hosp', re: /병원|의원|내과|치과|한의원/ }, { id: 'plant', re: /공장|바이오|제약|산단/ }], base: 'bldg' },
  { cls: 'viteach', group: 'service', codes: [], name: /베트남어.*(강사|교사|선생|과외|튜터)|(강사|교사|과외|튜터).*베트남어/ },
  { cls: 'interp', group: 'service', codes: [], name: /통역|번역/ },
  { cls: '5501', group: 'care', codes: ['5501'], name: /요양보호사|간병/, envs: [{ id: 'home', codes: ['550102'], re: /재가|방문\s*요양/ }, { id: 'daycare', re: /데이케어|주간\s*(보호|담당)/ }], base: 'facility' },
  { cls: '2321', group: 'care', codes: ['2321'], name: /보육\s*교사|어린이집/ },
  { cls: '2311', group: 'care', codes: ['2311'], name: /사회복지사/ },
  { cls: '2329', group: 'care', codes: ['2329', '3068'], name: /생활지도원|재활사|재활\s*교사/ },
  { cls: '3075', group: 'care', codes: ['3075'], name: /간호\s*조무/, envs: [{ id: 'ward', re: /병동|입원/ }], base: 'clinic' },
  { cls: '87', group: 'factory', codes: ['87', '890006'], name: /식품|육가공|수산\s*가공|제과\s*공장|도시락\s*공장|김치\s*공장/ },
  { cls: '53', group: 'food', codes: ['53'], name: /조리|주방|요리|급식|서빙|홀\s*(서빙|직원|알바|매니저)|웨이터|식당|레스토랑|카페|바리스타|커피|패스트푸드|햄버거|버거|맥도날드|롯데리아|KFC|맘스터치|서브웨이|쌀국수/i,
    envs: [{ id: 'viet', re: /베트남|쌀국수|분짜|반미|월남쌈/ }, { id: 'fast', re: /패스트푸드|햄버거|버거|맥도날드|롯데리아|KFC|맘스터치|서브웨이/i }, { id: 'cafe', re: /카페|커피|바리스타|베이커리|디저트|스타벅스|투썸|이디야/ }, { id: 'hall', re: /서빙|홀|웨이터|웨이트리스/ }], base: 'kitchen' },
  { cls: '5419', group: 'service', codes: ['541'], name: /경비|경호|보안/ },
  { cls: '027', group: 'office', codes: ['027'], name: /회계|경리/ },
  { cls: '0284', group: 'office', codes: ['0284'], name: /창고\s*관리|자재\s*검수/ },
  { cls: '6121', group: 'office', codes: ['6121', '0262'], name: /영업/ },
  { cls: 'store', group: 'service', codes: ['6154'], name: /편의점|(?<!스)마트|슈퍼마켓|캐셔|계산원|판매원|매장\s*(직원|관리|알바)/,
    envs: [{ id: 'cvs', re: /편의점|GS25|CU|세븐일레븐|이마트\s*24|미니스톱/ }, { id: 'mart', re: /(?<!스)마트|슈퍼|식자재|홈플러스|코스트코|하나로/ }], base: 'cvs' },
  { cls: 'event', group: 'service', codes: [], name: /행사|이벤트|전시회|박람회|축제|콘서트|공연\s*스태프/ },
  { cls: '02', group: 'office', codes: ['02', '4205'], name: /사무원|사무\s*보조|전산|일반직/ },
  { cls: '1591', group: 'eng', codes: ['1591'], name: /제도사|캐드|CAD/i },
  { cls: '1403', group: 'eng', codes: ['14'], name: /토목|시공\s*기술자/ },
  { cls: '15', group: 'eng', codes: ['15'], name: /기술자|연구원|엔지니어|개발자/, envs: [{ id: 'lab', codes: ['1511', '1551', '1552', '1553'], re: /연구|개발/ }] },
  { cls: '7', group: 'build', codes: ['7'], name: /건설|공사\s*현장|철근|형틀|목수|조공|잡부|인테리어|타일|미장|철거/ },
  { cls: 'logi', group: 'logistics', codes: [], name: /상하차|하역|분류|피킹|패킹|물류|창고|입출고|택배\s*(허브|터미널|센터)/,
    envs: [{ id: 'cold', re: /냉동|냉장|콜드/ }, { id: 'load', re: /상하차|하역|적재/ }, { id: 'pick', re: /피킹|패킹|입출고|출고|포장/ }], base: 'sort' },
  { cls: '62', group: 'logistics', codes: ['62'], name: /운전원|배송|배달|택배|화물|집배/, envs: [{ id: 'postal', codes: ['6243'], re: /집배|우체국|우편/ }] },
  { cls: '9', group: 'farm', codes: ['9'], name: /농업|농장|비닐하우스|과수원|축사|양돈|양계|축산|목장|양식장|어선|선원|어업|수확|재배/,
    envs: [{ id: 'fishing', re: /어선|선원|어업|조업/ }, { id: 'aquafarm', re: /양식|전복|광어|넙치/ }, { id: 'livestock', re: /축사|양돈|양계|축산|목장|한우|젖소|돼지|닭/ }, { id: 'orchard', re: /과수원|사과|복숭아|감귤|포도|과일/ }, { id: 'greenhouse', re: /비닐하우스|하우스|시설\s*재배|딸기|토마토|파프리카|오이|버섯/ }] },
  { cls: '8132', group: 'factory', codes: ['8131', '8132'], name: /공작\s*기계|CNC|선반|MCT|머시닝/i },
  { cls: '8241', group: 'factory', codes: ['824'], name: /용접/, envs: [{ id: 'ship', re: /조선|선박|중공업|도크/ }] },
  { cls: '81', group: 'factory', codes: ['81', '831'], name: /설치.*정비|보일러/ },
  { cls: '83', group: 'factory', codes: ['83'], name: /전자|반도체|PCB|SMT|디스플레이|배터리|2차\s*전지/i },
  { cls: '8162', group: 'factory', codes: ['816'], name: /조립/ },
  { cls: '85', group: 'factory', codes: ['85'], name: /화학|플라스틱|사출|고무/ },
  { cls: '86', group: 'factory', codes: ['86'], name: /봉제|재봉|미싱|의류|섬유|원단/ },
  { cls: '8900', group: 'factory', codes: ['89'], name: /단순\s*종사원|생산직|제조|포장/, envs: [{ id: 'auto', re: /자동차|차량|부품/ }] },
  { cls: '82', group: 'factory', codes: ['82'], name: /금속|주조|도장|단조|프레스|판금|도금/, envs: [{ id: 'paint', re: /도장|페인트|도색/ }] },
]
export const PHOTO_GROUPS = ['care', 'food', 'clean', 'service', 'office', 'eng', 'logistics', 'factory', 'build', 'farm'] as const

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
