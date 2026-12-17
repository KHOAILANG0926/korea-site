import { describe, expect, it } from 'vitest'
import { jobPhoto, photoScene, OCC_CLASSES, PHOTO_GROUPS, type JobPhotoEntry } from './jobPhoto'
import manifest from './jobPhotos.json'

// 실제 공고 사례(운영 공고 72건의 공식 직종 코드·직종명·제목, 2026-12-15)
const job = (title: string, 직종 = '', code = '', id = 'a1', imageUrl: string | null = null, company = '') =>
  ({ id, title, desc: [company && `회사명: ${company}`, 직종 && `모집 직종: ${직종}`].filter(Boolean).join('\n'), imageUrl, attrs: { extracted: code ? { job_code: code } : {} } })
const sc = (...a: Parameters<typeof job>) => photoScene(job(...a))?.id

describe('photoScene — 공식 직종 코드 먼저, 없으면 공식 직종명, 없으면 제목', () => {
  it('6자리 코드가 세부 장면을 정한다(재가 요양 550102 / 요양원 550101)', () => {
    expect(sc('요양보호사 구인', '요양보호사', '550102')).toBe('5501-home')
    expect(sc('민들레요양원에서 요양보호사님 모십니다', '요양보호사(노인요양사)', '550101')).toBe('5501-facility')
  })
  it('같은 직종이라도 작업 환경이 다르면 다른 장면(제목·회사명)', () => {
    expect(sc('주간 담당 요양보호사 채용 공고', '요양보호사(노인요양사)', '550101', 'x', null, '홍광데이케어센터')).toBe('5501-daycare')
    expect(sc('[미화원 구인] 향남서봉마을2단지아파트', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)', '561101')).toBe('5611-apt')
    expect(sc('[평택 고덕동] 속편한주내과의원 미화원 모집', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)', '561101')).toBe('5611-hosp')
    expect(sc('빌딩 청소원 모집', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)', '561101')).toBe('5611-bldg')
    expect(sc('서산부인과 병동(3교대) 간호조무사', '간호조무사(요양병원 제외)', '307501')).toBe('3075-ward')
    expect(sc('9인 시설 요양원 조리사 모집', '기타 조리사', '531900')).toBe('53-kitchen')
  })
  it('세부 코드로 정해지는 환경·분류(건설 품질관리 028507·우편집배 624300·식품 단순 890006 → 식품 생산)', () => {
    expect(sc('품질 관리자 모집', '품질관리 사무원(건설)', '028507')).toBe('0285-site')
    expect(sc('기간제직원(집배) 채용', '우편집배원', '624300')).toBe('62-postal')
    expect(sc('군북공장 식품생산직 모집', '식품 분야 단순 종사원', '890006')).toBe('87')
  })
  it('가장 긴 앞자리가 맞는 분류(8132 CNC는 81 설비 정비가 아니다)', () => expect(sc('CNC 선반 오퍼레이터', 'CNC 선반 조작원(NC 선반 조작원)', '813201')).toBe('8132'))
  it('여러 코드를 한 분류로(기술 영업 612100·영업 기획 026202)', () => { expect(sc('기술영업직', '기술 영업원', '612100')).toBe('6121'); expect(sc('영업직 직원 모집공고', '영업 기획·관리·지원 사무원', '026202')).toBe('6121') })
  it('코드가 없으면 공식 직종명(직종명에 섞인 다른 낱말에 끌리지 않음)', () => {
    expect(sc('사무직원(경리) 채용', '회계 사무원')).toBe('027')
    expect(sc('생산 및 영업관리 직원', '생산관리 사무원(화학·섬유·의료)')).toBe('0285-plant')
    expect(sc('빌딩 청소원 모집', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)')).toBe('5611-bldg')
  })
  it('코드가 없어도 공식 세부 직종명이 정하는 환경은 직종명으로(재가 요양보호사)', () => expect(sc('요양보호사 구인', '재가 요양보호사')).toBe('5501-home'))
  it('직종명도 없으면 제목', () => expect(sc('CNC 선반 오퍼레이터 채용')).toBe('8132'))
  it('외국인이 실제로 하는 일(대표 2026-12-17): 학생 알바·공장·물류·건설 보조·농축어업·청소의 작업 환경', () => {
    expect(sc('홀서빙 알바 구합니다')).toBe('53-hall')
    expect(sc('주방보조 아르바이트')).toBe('53-kitchen')
    expect(sc('맥도날드 크루 모집 (주말)')).toBe('53-fast')
    expect(sc('카페 바리스타 파트타이머')).toBe('53-cafe')
    expect(sc('베트남 쌀국수 식당 서빙')).toBe('53-viet')
    expect(sc('GS25 편의점 야간 알바')).toBe('store-cvs')
    expect(sc('식자재마트 매장 직원')).toBe('store-mart')
    expect(sc('스마트팩토리 생산직 모집')).toBe('8900')
    expect(sc('호텔 객실 정리(하우스키핑) 알바')).toBe('5611-hotel')
    expect(sc('박람회 행사 스태프 단기')).toBe('event')
    expect(sc('베트남어 통역 가능자')).toBe('interp')
    expect(sc('베트남어 강사 모집')).toBe('viteach')
    expect(sc('전자부품 조립 생산직')).toBe('83')
    expect(sc('자동차 부품 생산직', '제조 단순 종사원', '890001')).toBe('8900-auto')
    expect(sc('도장 작업자 모집', '도장원', '825100')).toBe('82-paint')
    expect(sc('조선소 용접공', '선박 용접원', '824101')).toBe('8241-ship')
    expect(sc('봉제공장 미싱사 구함')).toBe('86')
    expect(sc('택배 상하차 일용직')).toBe('logi-load')
    expect(sc('물류센터 피킹 알바')).toBe('logi-pick')
    expect(sc('냉동창고 입출고 작업자')).toBe('logi-cold')
    expect(sc('택배 분류 야간')).toBe('logi-sort')
    expect(sc('건설현장 잡부(조공)')).toBe('7')
    expect(sc('딸기 비닐하우스 수확 작업')).toBe('9-greenhouse')
    expect(sc('사과 과수원 일손')).toBe('9-orchard')
    expect(sc('양돈 농장 축사 관리')).toBe('9-livestock')
    expect(sc('전복 양식장 근무자')).toBe('9-aquafarm')
    expect(sc('어선 선원 모집')).toBe('9-fishing')
    expect(sc('아파트 청소원 모집')).toBe('5611-apt')
  })
  it('아무 분류도 아니면 null', () => expect(sc('함께할 동료를 찾습니다')).toBeUndefined())
})

const imgs: JobPhotoEntry[] = [
  { id: 'h1', scene: '5501-home', file: '/jobs/h1.webp', kind: 'photo', source: 't', status: 'ready' },
  { id: 'h2', scene: '5501-home', file: '/jobs/h2.webp', kind: 'photo', source: 't', status: 'ready' },
  { id: 'h3', scene: '5501-home', file: '/jobs/h3.webp', kind: 'photo', source: 't', status: 'planned' },
  { id: 'c1', scene: 'care', file: '/jobs/c1.webp', kind: 'ai', source: 't', status: 'ready' },
]
describe('jobPhoto — 사업장 사진 → 장면 → 분류 → 묶음 → 준비 중', () => {
  it('공고 사진이 있으면 사업장 사진', () => expect(jobPhoto(job('재가', '재가 요양보호사', '550102', 'x', 'https://x/p.jpg'), imgs)).toEqual({ kind: 'workplace', src: 'https://x/p.jpg' }))
  it('같은 장면 여러 장을 공고마다 나눠 쓰고, 같은 공고는 늘 같은 사진, 제작 전(planned)은 쓰지 않음', () => {
    const pick = (i: number) => jobPhoto(job('재가', '재가 요양보호사', '550102', `job-${i}`), imgs).src
    expect(pick(3)).toBe(pick(3)); expect(new Set(Array.from({ length: 20 }, (_, i) => pick(i)))).toEqual(new Set(['/jobs/h1.webp', '/jobs/h2.webp']))
  })
  it('장면·분류 사진이 없으면 묶음 일반(AI 표시)', () => expect(jobPhoto(job('보육교사', '보육교사', '232100'), imgs)).toEqual({ kind: 'reference', src: '/jobs/c1.webp', scene: '2321', ai: true }))
  it('묶음 사진도 없으면 다른 직무 사진으로 채우지 않음', () => expect(jobPhoto(job('용접원', '기타 용접원', '824106'), imgs)).toEqual({ kind: 'reference', src: null, scene: '8241', ai: false }))
})

describe('사진 제작 목록(jobPhotos.json)', () => {
  const list = (manifest as { images: JobPhotoEntry[] }).images
  const scenes = new Set<string>([...PHOTO_GROUPS, ...OCC_CLASSES.flatMap((c) => [c.cls, ...(c.envs ?? []).map((e) => `${c.cls}-${e.id}`), ...(c.base ? [`${c.cls}-${c.base}`] : [])])])
  it('초기 제작분 40장', () => expect(list.filter((m) => m.batch === 'init-2026-12')).toHaveLength(40))
  it('뺀 직무(요양·보육·상담·간호·회계·사무·영업·CAD·토목·연구·품질·경비·화물차 운전)의 사진은 없다', () => {
    const removed = new Set(OCC_CLASSES.filter((c) => ['care', 'office', 'eng'].includes(c.group) || ['5419', '62'].includes(c.cls)).map((c) => c.cls))
    for (const m of list) expect(removed.has(m.scene.split('-')[0]) || ['care', 'office', 'eng'].includes(m.scene), m.id).toBe(false)
  })
  it('고유 파일 이름 = kr-job-<분류코드>-<번호>, 파일 주소는 /jobs/<이름>.webp', () => {
    expect(new Set(list.map((m) => m.id)).size).toBe(list.length)
    for (const m of list) { expect(m.id).toBe(`kr-job-${m.scene}-${m.id.slice(-2)}`); expect(m.file).toBe(`/jobs/${m.id}.webp`) }
  })
  it('분류코드는 표에 있는 장면·분류·묶음', () => { for (const m of list) expect(scenes.has(m.scene), m.id).toBe(true) })
  it('사진을 넣었으면(ready) 종류와 출처가 있어야 한다', () => { for (const m of list.filter((x) => x.status === 'ready')) expect(!!m.kind && !!m.source, m.id).toBe(true) })
})
