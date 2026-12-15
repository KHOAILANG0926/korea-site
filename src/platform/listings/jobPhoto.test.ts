import { describe, expect, it } from 'vitest'
import { jobPhoto, photoScene, type JobPhotoEntry } from './jobPhoto'

const job = (title: string, 직종 = '', id = 'a1', imageUrl: string | null = null) => ({ id, title, desc: 직종 ? `회사명: 시험\n모집 직종: ${직종}` : '', imageUrl })
const imgs: JobPhotoEntry[] = [
  { id: 'ch1', scene: 'care_home', file: '/jobs/care_home-1.webp', kind: 'photo', source: 'test' },
  { id: 'ch2', scene: 'care_home', file: '/jobs/care_home-2.webp', kind: 'photo', source: 'test' },
  { id: 'cg', scene: 'care', file: '/jobs/care.webp', kind: 'ai', source: 'test' },
]

describe('photoScene — 공식 직종명 먼저, 없으면 제목(실제 공고 사례)', () => {
  it('직종명이 제목보다 먼저', () => expect(photoScene(job('자동차 전문 수리 기술자 채용', '기계 부품 조립원'))).toBe('factory_line'))
  it('청소원 직종명 속 "공장 등"은 공장이 아니다', () => expect(photoScene(job('빌딩 청소원 모집', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)'))).toBe('cleaning'))
  it('납품 운전원의 "납품영업 포함"은 영업이 아니다', () => expect(photoScene(job('종량제봉투 배달사원 모집', '배송·납품 운전원(납품영업 포함)'))).toBe('delivery'))
  it('생산관리 사무원은 생산 라인이 아니라 사무', () => expect(photoScene(job('생산 및 영업관리 직원', '생산관리 사무원(화학·섬유·의료)'))).toBe('office_factory'))
  it('재가 요양과 요양원 구분', () => { expect(photoScene(job('재가요양보호사', '재가 요양보호사'))).toBe('care_home'); expect(photoScene(job('요양원 요양보호사', '요양보호사(노인요양사)'))).toBe('care_facility') })
  it('직종명이 없으면 제목', () => expect(photoScene(job('CNC 선반 오퍼레이터 채용'))).toBe('cnc'))
  it('아무 장면도 아니면 null', () => expect(photoScene(job('함께할 동료를 찾습니다'))).toBeNull())
})

describe('jobPhoto — 사업장 사진 → 직무 참고 이미지 → 준비 중', () => {
  it('공고 사진이 있으면 사업장 사진(참고 이미지 안 씀)', () => expect(jobPhoto(job('재가요양', '재가 요양보호사', 'x', 'https://x/p.jpg'), imgs)).toEqual({ kind: 'workplace', src: 'https://x/p.jpg' }))
  it('같은 장면 사진 중 하나, 같은 공고는 늘 같은 사진', () => {
    const a = jobPhoto(job('재가요양', '재가 요양보호사', 'id-1'), imgs); const b = jobPhoto(job('재가요양', '재가 요양보호사', 'id-1'), imgs)
    expect(a).toEqual(b); expect(a.kind === 'reference' && ['/jobs/care_home-1.webp', '/jobs/care_home-2.webp'].includes(a.src!)).toBe(true)
  })
  it('같은 장면 사진 여럿을 공고마다 나눠 씀', () => {
    const used = new Set(Array.from({ length: 20 }, (_, i) => { const p = jobPhoto(job('재가요양', '재가 요양보호사', `job-${i}`), imgs); return p.src }))
    expect(used.size).toBe(2)
  })
  it('장면 사진이 없으면 같은 묶음 일반 사진(AI 표시)', () => expect(jobPhoto(job('보육교사', '보육교사'), imgs)).toEqual({ kind: 'reference', src: '/jobs/care.webp', scene: 'childcare', ai: true }))
  it('묶음 사진도 없으면 다른 직무 사진으로 채우지 않음', () => expect(jobPhoto(job('용접원', '기타 용접원'), imgs)).toEqual({ kind: 'reference', src: null, scene: 'weld_cast', ai: false }))
})
