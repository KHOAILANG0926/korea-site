import { describe, expect, it } from 'vitest'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { assessTrust, bizNumber, suspectReasons } from '../../api/_lib/trust.js'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { applyWay, sourceDef } from '../../api/_lib/sources.js'

describe('허위 의심 문구', () => {
  it('돈을 먼저 내게 함·통장 대여·현금 수거·신분증 먼저 요구를 잡는다(한·베)', () => {
    expect(suspectReasons('교육비 30만원 선입금 후 출근')).toEqual(['suspect_fee'])
    expect(suspectReasons('Đặt cọc 2 triệu trước khi đi làm')).toEqual(['suspect_fee'])
    expect(suspectReasons('통장 대여만 하면 월 300')).toEqual(['suspect_account'])
    expect(suspectReasons('고객 현금 수거 후 전달 업무, 일당 30만')).toEqual(['suspect_cash'])
    expect(suspectReasons('Quán hát chị tuyển nữ - 20-39t')).toEqual(['suspect_adult'])
    expect(suspectReasons('Quán phở cần tuyển nhân viên chạy bàn')).toEqual([])
    expect(suspectReasons('지원 시 신분증 사진 보내주세요')).toEqual(['suspect_identity'])
  })
  it('신고 없이 일하는 자리·마사지·대리 출석을 잡고, 신고하는 자리·청소·식당은 잡지 않는다', () => {
    expect(suspectReasons('không đklt, không khai thuế')).toEqual(['suspect_unreported']); expect(suspectReasons('lương 11k k khai thuế')).toEqual(['suspect_unreported']); expect(suspectReasons('không cần visa')).toEqual(['suspect_unreported'])
    expect(suspectReasons('Tiệm mát xa ở Daegu')).toEqual(['suspect_adult']); expect(suspectReasons('Cần bạn điểm danh hộ')).toEqual(['suspect_proxy'])
    for (const ok of ['Du học sinh bắt buộc đăng ký làm thêm', 'lương 12.000w -3.3% thuế', 'ĐKLT được, Topik 3', 'Tìm bạn làm thay từ ngày 2/2', '세금신고 필수']) expect(suspectReasons(ok)).toEqual([])
  })
  it('보통 공고 문구는 잡지 않는다(4대보험·수수료 없음·보증금 있는 숙소 안내 아님)', () => {
    expect(suspectReasons('4대보험, 기숙사 제공, 식사 2식\n월급 250만원\n문의 010-1234-5678')).toEqual([])
    expect(suspectReasons('소개 수수료 없음, 직접 채용')).toEqual([])
    expect(suspectReasons('[사회보험·퇴직급여] 국민연금, 고용보험')).toEqual([])
  })
})

describe('사업자등록번호', () => {
  it('검증 숫자가 맞으면 번호, 틀리면 invalid, 없으면 빈 값', () => {
    expect(bizNumber('사업자등록번호: 220-81-62517')).toBe('220-81-62517')
    expect(bizNumber('사업자번호 2208162518')).toBe('invalid')
    expect(bizNumber('회사명: 가나다')).toBe('')
  })
})

describe('신뢰도', () => {
  const base = { company: '(주)원진엠앤티', located: true, contact: '051-315-4755', text: '모집 공고', deadline: true }
  it('공공 기관 출처 + 회사 + 좌표 확인 = high, 커뮤니티 = normal', () => {
    const h = assessTrust({ ...base, source: sourceDef('work24') }); expect(h.level).toBe('high'); expect(h.signals).toEqual(['official_source', 'company_named', 'address_located', 'landline_contact', 'deadline_stated'])
    expect(assessTrust({ ...base, source: sourceDef('facebook') }).level).toBe('normal')
  })
  it('의심 문구·회사 없음·사업자번호 틀림·목록에 없는 출처 = low', () => {
    expect(assessTrust({ ...base, source: sourceDef('work24'), text: '보증금 50만원 먼저 입금' }).level).toBe('low')
    expect(assessTrust({ ...base, source: sourceDef('work24'), company: '' }).level).toBe('low')
    expect(assessTrust({ ...base, source: sourceDef('work24'), text: '사업자등록번호: 220-81-62518' }).level).toBe('low')
    const u = assessTrust({ ...base, source: null }); expect(u.level).toBe('low'); expect(u.signals).toContain('unknown_source')
  })
  it('지원 방식은 공고에 적힌 연락 수단(링크 없음)', () => {
    expect(applyWay('010-1234-5678', '카톡 문의 가능')).toEqual({ method: 'contact', channels: ['phone', 'kakao'] })
    expect(applyWay('', 'Liên hệ Zalo 0901234567 hoặc a@b.com')).toEqual({ method: 'contact', channels: ['phone', 'email', 'zalo'] })
  })
})
