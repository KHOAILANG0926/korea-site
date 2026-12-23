// 판독: 원문 글에서 회사·주소·급여·직무를 읽는다(규칙 기반, 한 곳). 수집기가 값을 이미 넘겼으면 그 값이 우선. 못 읽으면 빈 값 — 추정해 채우지 않는다.
const LABEL = (names) => new RegExp(`^\\s*(?:\\d{1,2}[.)]\\s*)?[\\[(【]?\\s*(?:${names})\\s*[\\])】]?\\s*[:：]\\s*(.+)$`, 'm')
const COMPANY = LABEL('회사명|업체명|상호|회사|업체')
const ADDRESS = LABEL('근무지|근무지주소|근무장소|주소|위치|회사주소')
const JOB = LABEL('모집\\s*직종|모집\\s*분야|직종|담당\\s*업무|직무')
const PRICE = /((?:월급|월\s*급여|시급|일급|일당|연봉|급여)\s*[:：]?\s*약?\s*[\d,.]+\s*(?:만\s*원|만원|원|천원|만)?(?:\s*(?:이상|~|-)\s*[\d,.]*\s*(?:만\s*원|만원|원)?)?)/
const CORP = /(?:\(주\)|㈜|주식회사)\s*([^\s,()]{2,20})|([^\s,()]{2,20})\s*(?:\(주\)|㈜)/

// 베트남어 글(한국 거주 베트남인 커뮤니티): 급여는 'Lương 12k'·'lương 3tr3 đến 3tr4'처럼 적힌 글자 그대로(금액으로 바꾸지 않음, 동(VND) 급여는 읽지 않음),
// 주소는 'Địa chỉ …' 줄에 한글 도로명·동리 + 번지가 있을 때만(역 이름·지역만 적힌 글은 근무지 좌표가 아니라 읽지 않음).
const VI_AMT = '\\d[\\d.,]*\\s*(?:triệu|tr|củ|k|won|₩|원)(?:\\s?\\d{1,3}(?:\\s*k)?(?![\\dhg:]))?(?:\\s*won)?'
const VI_PRICE = new RegExp(`(?:lương|thu\\s*nhập)(?:\\s+(?:cơ\\s*bản|theo|ngày|tháng|giờ|trên|khoảng|từ|trung\\s*bình)){0,3}\\s*[:：]?\\s*(?:\\d[\\d.,]*\\s*[~\\-–]\\s*)?${VI_AMT}(?:\\s*(?:[~\\-–]|đến)\\s*${VI_AMT})*(?:\\s*(?:/|1)\\s*(?:ngày|ngay|tháng|giờ|h)(?!\\p{L}))?(?!\\s*(?:vnđ|vnd|đồng))(?!\\p{L})`, 'iu')
const VI_ADDRESS = /^\s*[-•*+]?\s*(?:\d{1,2}[.)]\s*)?(?:địa\s*chỉ|đ\/?c)(?!\p{L})[^\n가-힣]*([가-힣][^\n]*)$/imu
const KR_LOT = /[가-힣\d](?:로|길|동|리|가)\s*\d/
/** 도로명·동리 뒤에 번지가 적힌 주소인지(역 이름·지역만 적힌 글은 아님). */
export const hasLot = (address) => KR_LOT.test(String(address ?? '').normalize('NFC'))

export function readPost(text) {
  const t = String(text ?? '').normalize('NFC')
  const company = (COMPANY.exec(t)?.[1] ?? '').trim() || (() => { const m = CORP.exec(t); return m ? (m[1] ?? m[2]) : '' })()
  const vi = (VI_ADDRESS.exec(t)?.[1] ?? '').trim()
  const address = (ADDRESS.exec(t)?.[1] ?? '').trim() || (KR_LOT.test(vi) ? vi : '')
  const price = (PRICE.exec(t)?.[1] ?? VI_PRICE.exec(t)?.[0] ?? '').replace(/\s+/g, ' ').trim()
  const job = (JOB.exec(t)?.[1] ?? '').trim()
  return { company: company.slice(0, 80), address: address.slice(0, 200), price: price.slice(0, 60), job: job.slice(0, 80) }
}
