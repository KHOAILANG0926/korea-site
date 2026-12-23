// 허위 의심·신뢰도 판정(규칙, 한 곳). JOBI의 '수수료·보증금 받는 소개소는 수집하지 않음'을 한국 상황(선입금·통장 대여·현금 수거·개인정보 요구)에 맞춰 옮겼다.
// 의심 글은 지우지 않고 숨김+이유(attrs.review의 suspect_*)로 등록한다 — 관리자가 원문을 보고 공개하거나 숨긴 채 둔다(오판이어도 되돌릴 수 있게).
// 신뢰도(attrs.trust)는 관리자 확인용 기록이며 이용자 화면에는 아직 보이지 않는다(표시 방식은 대표 결정 뒤).
const SUSPECT = [
  // 지원자에게 돈을 먼저 내게 함
  ['suspect_fee', /(선입금|입회비|가입비|등록비|교육비|보증금|수수료|소개비)[^\n]{0,15}(입금|선납|납부|지불|내야|내고|먼저|필요)|(phí|tiền\s*cọc|đặt\s*cọc)[^\n]{0,20}(trước|nộp|chuyển)/i],
  // 통장·카드 빌려주기(대포통장)
  ['suspect_account', /(통장|체크\s*카드|계좌)[^\n]{0,6}(대여|양도|임대|매입|빌려)|cho\s*thuê\s*tài\s*khoản|mượn\s*tài\s*khoản/i],
  // 현금 받아 전달(보이스피싱 수거책)
  ['suspect_cash', /(현금|돈)[^\n]{0,6}(수거|전달|인출|받아\s*전달)|thu\s*tiền\s*mặt|chuyển\s*tiền\s*mặt/i],
  // 신분증·인증서·비밀번호를 먼저 보내라고 함
  ['suspect_identity', /(신분증|공인\s*인증서|OTP|비밀번호|여권)[^\n]{0,10}(보내|전송|사진|맡기)|(gửi|chụp)[^\n]{0,10}(căn\s*cước|hộ\s*chiếu|mật\s*khẩu)/i],
  // 유흥 접객(노래방 도우미 등, 외국인 여성 대상 — 불법 접객): 커뮤니티 그룹에 실제로 올라오는 문구
  ['suspect_adult', /quán\s*hát[^\n]{0,30}tuyển|tuyển[^\n]{0,30}quán\s*hát|노래방\s*도우미|유흥\s*(?:접객|업소)|마사지|스웨디시|mát\s*xa|massage/iu],
  // 세금 신고·시간제 취업 허가 없이 일하는 자리(지원자가 단속·체류 자격 불이익을 받음, 대표 2026-12-23)
  ['suspect_unreported', /(?:không|ko|k)\s*(?:cần\s*|phải\s*)?(?:khai\s*(?:báo\s*)?|báo\s*)thuế|(?:không|ko|k)\s*(?:cần\s*)?(?:đklt|đăng\s*k[ýí]\s*làm\s*thêm|visa)(?!\p{L})|세금\s*신고\s*(?:안\s*함|없음)/iu],
  // 대리 출석·대리 시험
  ['suspect_proxy', /(?:điểm\s*danh|đi\s*học|thi)\s*(?:hộ|thay)(?!\p{L})|대리\s*(?:출석|시험)/iu],
]
export function suspectReasons(text) { const t = String(text ?? '').normalize('NFC'); return SUSPECT.filter(([, re]) => re.test(t)).map(([k]) => k) }

/** 사업자등록번호(000-00-00000)를 원문에서 읽고 검증 숫자가 맞는지 본다. 없으면 '', 형식은 맞는데 검증 숫자가 틀리면 'invalid'. */
const BIZ = /사업자\s*(?:등록)?\s*번호\s*[:：]?\s*(\d{3})[\s-]?(\d{2})[\s-]?(\d{5})/
export function bizNumber(text) {
  const m = BIZ.exec(String(text ?? '')); if (!m) return ''
  const d = (m[1] + m[2] + m[3]).split('').map(Number); const w = [1, 3, 7, 1, 3, 7, 1, 3, 5]
  const sum = w.reduce((s, x, i) => s + x * d[i], 0) + Math.floor((d[8] * 5) / 10)
  return (10 - (sum % 10)) % 10 === d[9] ? `${m[1]}-${m[2]}-${m[3]}` : 'invalid'
}

/** 공고 신뢰도: 확인된 사실(신호)만 모아 단계를 정한다. 추정으로 올리지 않는다.
 *  high = 공공 기관 출처 + 회사 + 좌표 확인 / low = 의심 문구·회사 없음·사업자번호 틀림·목록에 없는 출처 / 그 밖 normal. */
export function assessTrust({ source, company, located, contact, text, deadline }) {
  const signals = []
  if (source?.type === 'official') signals.push('official_source')
  if (!source) signals.push('unknown_source')
  if (company) signals.push('company_named')
  const biz = bizNumber(text)
  if (biz === 'invalid') signals.push('biz_number_invalid'); else if (biz) signals.push('biz_number_valid')
  if (located) signals.push('address_located')
  if (/(?:^|\D)0(?:2|[3-6]\d)[\s.-]?\d{3,4}[\s.-]?\d{4}/.test(`${contact}\n${text}`)) signals.push('landline_contact')
  if (deadline) signals.push('deadline_stated')
  const suspect = suspectReasons(text)
  const level = suspect.length || !company || biz === 'invalid' || !source ? 'low' : source.type === 'official' && located ? 'high' : 'normal'
  return { level, signals, suspect, ...(biz && biz !== 'invalid' ? { biz_number: biz } : {}) }
}
