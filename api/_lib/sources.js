// 수집원 목록(한 곳). 새 출처를 받으려면 여기 한 줄을 더한다(코드 변경 PR — 수집기만 바꿔 몰래 늘리지 않게).
// type: official(공공 기관 공고) / community(커뮤니티·SNS 글). apply: 지원 방식 — 수집 글은 모두 '공고에 적힌 연락처로 직접'(contact)이며,
// 우리 사이트 간편 지원(in-app)은 직접 등록 글만 받는다(DB external_listing). 원문 주소(URL)는 어떤 출처든 받지도 저장하지도 않는다.
// 목록에 없는 출처의 글은 버리지 않고 숨김+이유(unknown_source)로 등록한다 — 관리자가 확인해 목록에 넣거나 숨긴 채 둔다.
export const SOURCES = {
  work24: { label: '고용24', type: 'official', apply: 'contact' },
  facebook: { label: 'Facebook', type: 'community', apply: 'contact' },
}
export const sourceDef = (source) => SOURCES[source] ?? null

const PHONE = /(?:\+?82[\s-]?)?0?1[0-9][\s.-]?\d{3,4}[\s.-]?\d{4}|0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}|\+?84[\s.-]?\d[\d\s.-]{7,10}/
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
/** 지원 방식: 공고에 적힌 연락 수단(전화·이메일·카카오톡·Zalo). 화면·관리자 확인용, 링크는 만들지 않는다. */
export function applyWay(contact, text, fb = '') {
  const all = `${contact}\n${text}`
  const channels = [PHONE.test(all) && 'phone', EMAIL.test(all) && 'email', /카카오톡|카톡|kakao/i.test(all) && 'kakao', /zalo/i.test(all) && 'zalo', fb && 'facebook'].filter(Boolean)
  return { method: 'contact', channels }
}
