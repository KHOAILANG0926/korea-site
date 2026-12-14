// 판독: 원문 글에서 회사·주소·급여·직무를 읽는다(규칙 기반, 한 곳). 수집기가 값을 이미 넘겼으면 그 값이 우선. 못 읽으면 빈 값 — 추정해 채우지 않는다.
const LABEL = (names) => new RegExp(`^\\s*[\\[(【]?\\s*(?:${names})\\s*[\\])】]?\\s*[:：]\\s*(.+)$`, 'm')
const COMPANY = LABEL('회사명|업체명|상호|회사|업체')
const ADDRESS = LABEL('근무지|근무지주소|근무장소|주소|위치|회사주소')
const JOB = LABEL('모집\\s*직종|모집\\s*분야|직종|담당\\s*업무|직무')
const PRICE = /((?:월급|월\s*급여|시급|일급|일당|연봉|급여)\s*[:：]?\s*약?\s*[\d,.]+\s*(?:만\s*원|만원|원|천원|만)?(?:\s*(?:이상|~|-)\s*[\d,.]*\s*(?:만\s*원|만원|원)?)?)/
const CORP = /(?:\(주\)|㈜|주식회사)\s*([^\s,()]{2,20})|([^\s,()]{2,20})\s*(?:\(주\)|㈜)/

export function readPost(text) {
  const t = String(text ?? '')
  const company = (COMPANY.exec(t)?.[1] ?? '').trim() || (() => { const m = CORP.exec(t); return m ? (m[1] ?? m[2]) : '' })()
  const address = (ADDRESS.exec(t)?.[1] ?? '').trim()
  const price = (PRICE.exec(t)?.[1] ?? '').replace(/\s+/g, ' ').trim()
  const job = (JOB.exec(t)?.[1] ?? '').trim()
  return { company: company.slice(0, 80), address: address.slice(0, 200), price: price.slice(0, 60), job: job.slice(0, 80) }
}
