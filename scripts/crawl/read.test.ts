import { describe, expect, it } from 'vitest'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { readPost } from '../../api/_lib/read.js'

describe('베트남어 구인 글 판독(커뮤니티)', () => {
  const price = (t: string) => readPost(t).price
  it('급여는 적힌 글자 그대로', () => {
    expect(price('Lương 12k, từ t2-7')).toBe('Lương 12k')
    expect(price('Lương: 2tr8 (có trừ thuế)')).toBe('Lương: 2tr8')
    expect(price('Lương 140k 1ngay')).toBe('Lương 140k 1ngay')
    expect(price('Lương từ 3tr3 đến 3tr4 tuỳ tay nghề')).toBe('Lương từ 3tr3 đến 3tr4')
    expect(price('cần người phụ bếp lương 3 triệu 200 k tuần nghỉ 1 lần')).toBe('lương 3 triệu 200 k')
    expect(price('Nướng thịt , lương 13.000won')).toBe('lương 13.000won')
    expect(price('Thu nhập: 3,5 ~ 5tr/tháng')).toBe('Thu nhập: 3,5 ~ 5tr/tháng')
  })
  it('금액이 없거나 동(VND) 급여면 읽지 않는다', () => {
    expect(price('Lương thỏa thuận, 9:30~14:30')).toBe('')
    expect(price('Lương 10 ngày thanh toán')).toBe('')
    expect(price('Lương: 12 triệu VND')).toBe('')
  })
  it('주소는 번지가 있는 한글 주소만, 역·지역만 있으면 비움', () => {
    expect(readPost('Quán lòng\nĐịa chỉ quán 화원읍 명곡리 229-5 코스모스').address).toBe('화원읍 명곡리 229-5 코스모스')
    expect(readPost('Địa chỉ 의정부시 금오동 445-9').address).toBe('의정부시 금오동 445-9')
    expect(readPost('Địa chỉ 시흥시 (오이도역)').address).toBe('')
    expect(readPost('4. 주소: 서울 영등포구 영중로 15 타임스퀘어').address).toBe('서울 영등포구 영중로 15 타임스퀘어')
  })
})
