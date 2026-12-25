import { describe, expect, it } from 'vitest'
import type { Listing } from '../../platform/data/types'
import { jobPhoto } from './jobPhoto'

const L = (id: string, title: string, job?: string): Listing => ({ id, kind: 'job', ownerId: 'o', title, desc: '', price: '', city: '', country: 'KR', attrs: job ? { extracted: { job } } : {}, address: '', hidden: false, createdAt: 0 })

const F = (id: string, kind: string, title = 'Tuyển nhân viên'): Listing => ({ ...L(id, title), attrs: { facts: { kind } } })

describe('jobPhoto — 직종별 대신 사진', () => {
  it('커뮤니티(Facebook) 일자리는 정해진 직종 칸으로 고른다', () => {
    expect(jobPhoto(F('s', '홀서빙'))).toMatch(/^\/photos\/jobs\/serving-\d+\.webp$/)
    expect(jobPhoto(F('r', '식당 직원'))).toMatch(/^\/photos\/jobs\/serving-\d+\.webp$/)
    expect(jobPhoto(F('k', '주방 조리'))).toMatch(/^\/photos\/jobs\/(cook(-\d+)?|kitchen-assist-[2-5])\.webp$/)
    expect(jobPhoto(F('h', '주방 보조'))).toMatch(/^\/photos\/jobs\/kitchen-assist(-\d)?\.webp$/)
    expect(jobPhoto(F('c', '카페 음료'))).toMatch(/^\/photos\/jobs\/cafe-\d\.webp$/)
    expect(jobPhoto(F('m', '매장 직원'))).toBe('/photos/jobs/store.webp')
    expect(jobPhoto(F('d', '배달'))).toBe('/photos/jobs/delivery.webp')
    expect(jobPhoto(F('p', '공장 생산'))).toMatch(/^\/photos\/jobs\/(factory|packing|sorting)\.webp$/)
    expect(jobPhoto(F('w', '물류 창고'))).toBe('/photos/jobs/warehouse.webp')
    expect(jobPhoto(F('o', '호텔 객실 청소'))).toBe('/photos/jobs/cleaning.webp')
  })
  it('이름난 가게는 그 가게 사진, 같은 직종도 여러 장으로 나뉜다', () => {
    const shop = (id: string, s: string, kind = '직원 모집'): Listing => ({ ...L(id, 'Tuyển nhân viên'), attrs: { facts: { kind, shop: s } } })
    expect(jobPhoto(shop('k1', '교촌'))).toBe('/photos/jobs/brand-kyochon.webp')
    expect(jobPhoto(shop('k2', '교촌치킨 다산신도시2호점', '주방 조리'))).toBe('/photos/jobs/brand-kyochon.webp')
    expect(jobPhoto(L('k3', 'kyochon'))).toBe('/photos/jobs/brand-kyochon.webp')
    for (const [name, f] of [['노랑통닭', 'norang'], ['싸다김밥 청담역점', 'ssada'], ['후라이드참잘하는집 사당점', 'hoocham'], ['미스사이공 이수점', 'misssaigon'], ['GOBAN SIKDANG (고반식당)', 'goban']]) expect(jobPhoto(shop(name, name, '주방 조리'))).toBe(`/photos/jobs/brand-${f}.webp`)
    expect(jobPhoto(shop('b1', 'BHC'))).toBe('/photos/jobs/brand-bhc.webp')
    expect(jobPhoto(shop('b2', 'BBQ'))).toBe('/photos/jobs/brand-bbq.webp')
    expect(jobPhoto(shop('b3', 'BBQ치킨 논현점'))).toBe('/photos/jobs/brand-bbq.webp')
    expect(String(jobPhoto(shop('b4', '강남 고기 BBQ 식당')))).not.toContain('brand-')
    const chains: [string, string][] = [['이디야커피 구로점', 'ediya'], ['메가MGC커피 신촌점', 'mega'], ['MEGA COFFEE', 'mega'], ['컴포즈커피', 'compose'], ['빽다방', 'paik'], ['투썸플레이스', 'twosome'], ['스타벅스', 'starbucks'], ['파리바게트 잠실점', 'paris'], ['던킨', 'dunkin'], ['배스킨라빈스', 'baskin'], ["Mom's Touch", 'momstouch'], ['맘스터치 안산점', 'momstouch'], ['맥도날드', 'mcdonalds'], ['버거킹', 'burgerking'], ['Lotteria', 'lotteria'], ['KFC 강남점', 'kfc'], ['Subway', 'subway'], ['써브웨이', 'subway'], ['굽네치킨', 'goobne'], ['네네치킨', 'nene'], ['CU 역삼점', 'cu'], ['CU', 'cu'], ['GS25 마들역점', 'gs25'], ['7-Eleven', 'seveneleven'], ['올리브영', 'oliveyoung'], ['쿠팡 풀필먼트', 'coupang'], ['본죽&비빔밥', 'bonjuk'], ['한솥도시락', 'hansot']]
    const files = new Set(Object.keys(import.meta.glob('/public/photos/jobs/*.webp')))
    for (const [name, f] of chains) {
      expect(jobPhoto(shop(name, name, '주방 조리')), name).toBe(`/photos/jobs/brand-${f}.webp`)
      expect(files.has(`/public/photos/jobs/brand-${f}.webp`), f).toBe(true)
    }
    // 길 안내로 나온 체인 이름·일반 말은 그 체인 공고가 아니다
    for (const title of ['스타벅스 옆 식당 서빙', '맥도날드 건너편 고깃집', 'Quán ăn gần Starbucks tuyển phục vụ', 'Near subway station', 'Tuyển cu li', '쿠팡이츠 배달']) expect(String(jobPhoto(L(title, title))), title).not.toContain('brand-')
    const seen = new Set(Array.from({ length: 40 }, (_, i) => jobPhoto(F('v' + i, '홀서빙'))))
    expect(seen.size).toBeGreaterThanOrEqual(10)
  })
  it('맞는 사진이 없는 커뮤니티 직종은 다른 사진으로 대신하지 않는다', () => {
    for (const kind of ['농장', '수산', '건설', '미용 네일', '통역 번역', '직원 모집']) expect(jobPhoto(F('n' + kind, kind))).toBeNull()
  })
  it('모든 직종 사진 파일이 실제로 있다', () => {
    const files = new Set(Object.keys(import.meta.glob('/public/photos/jobs/*.webp')).map((k) => k.replace('/public', '')))
    for (const kind of ['홀서빙', '카페 음료', '매장 직원', '배달', '주방 조리', '주방 보조', '공장 생산', '물류 창고', '청소', '용접', '사무'])
      for (let i = 0; i < 6; i++) { const p = jobPhoto(F(String(i) + kind, kind)); expect(p && files.has(p)).toBeTruthy() }
  })

  it('고용24 공식 직종 이름으로 고른다', () => {
    expect(jobPhoto(L('1', '직원 모집', '기타 용접원'))).toBe('/photos/jobs/welding.webp')
    expect(jobPhoto(L('2', '직원 모집', 'CNC 선반 조작원(NC 선반 조작원)'))).toBe('/photos/jobs/machining.webp')
    expect(jobPhoto(L('3', '직원 모집', '플라스틱제품 생산기 조작원'))).toBe('/photos/jobs/plastic.webp')
    expect(jobPhoto(L('4', '직원 모집', '건물 청소원(공공건물,아파트,사무실,병원,상가,공장 등)'))).toBe('/photos/jobs/cleaning.webp')
    expect(jobPhoto(L('5', '직원 모집', '주방 보조원(일반 음식점)'))).toMatch(/^\/photos\/jobs\/kitchen-assist(-\d)?\.webp$/)
    expect(jobPhoto(L('6', '직원 모집', '창고 관리원(자재 검수원 포함)'))).toBe('/photos/jobs/warehouse.webp')
    expect(jobPhoto(L('7', '직원 모집', '간호조무사(요양병원 제외)'))).toBe('/photos/jobs/nurse.webp')
  })
  it('사무·기술직은 공장 낱말이 있어도 사무실 사진', () => {
    expect(jobPhoto(L('8', '생산관리', '생산관리 사무원(음식료품)'))).toBe('/photos/jobs/office.webp')
    expect(jobPhoto(L('9', '연구', '식품공학 기술자 및 연구원'))).toBe('/photos/jobs/office.webp')
  })
  it('맞는 사진이 없는 직종은 다른 사진으로 대신하지 않는다', () => {
    expect(jobPhoto(L('a', '요양보호사 모집', '재가 요양보호사'))).toBeNull()
    expect(jobPhoto(L('b', '보육교사 모집', '보육교사'))).toBeNull()
    expect(jobPhoto(L('c', '우편', '우편집배원'))).toBeNull()
    expect(jobPhoto(L('f', '공장 납품 기사', '화물차 및 특수차 운전원'))).toBeNull()
    expect(jobPhoto(L('g', '생산 설비 사무', '보일러 설치 및 정비원'))).toBeNull()
  })
  it('직종 이름이 없으면 제목으로, 같은 글은 늘 같은 사진', () => {
    expect(jobPhoto(L('d', '부산 공장 생산직'))).toMatch(/^\/photos\/jobs\/(factory|packing|sorting)\.webp$/)
    expect(jobPhoto(L('d', '부산 공장 생산직'))).toBe(jobPhoto(L('d', '부산 공장 생산직')))
    expect(jobPhoto(L('e', '아무 글'))).toBeNull()
    expect(jobPhoto(L('h', 'H-MCT, 5면가공기 경력자 모집'))).toBe('/photos/jobs/machining.webp')
  })
  it('고르는 사진 파일이 모두 있다', () => {
    const files = new Set(Object.keys(import.meta.glob('/public/photos/jobs/*.webp')).map((f) => f.replace('/public', '')))
    const existsSync = (f: string) => files.has(f.replace(/^public/, ''))
    for (const j of ['기타 용접원', 'CNC 선반', '플라스틱', '건물 청소원', '주방 보조원', '기타 조리사', '창고 관리원', '지게차', '간호조무사', '회계 사무원', '식품 분야 단순 종사원'])
      expect(existsSync(`public${jobPhoto(L('x', '', j))}`)).toBe(true)
    for (const id of ['1', '2', '3', '4', '5', '6']) expect(existsSync(`public${jobPhoto(L(id, '', '기타 제조 관련 단순 종사원'))}`)).toBe(true)
  })
})
