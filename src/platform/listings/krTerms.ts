// 공공 공고(고용24)에 늘 같은 글자로 나오는 값(급여 단위·근무요일·고용형태·사회보험·전형방법·지역)을 화면 언어로 보여 준다.
// 정해진 말만 바꾸는 표시용 표다(AI 호출·저장 없음). 한 조각이라도 모르는 말이면 전체를 원문 그대로 둔다 — 지어내지 않음.
type Pair = readonly [vi: string, en: string]
const TERMS: Record<string, Pair> = {
  서울: ['Seoul', 'Seoul'], 부산: ['Busan', 'Busan'], 대구: ['Daegu', 'Daegu'], 인천: ['Incheon', 'Incheon'], 광주: ['Gwangju', 'Gwangju'], 대전: ['Daejeon', 'Daejeon'],
  울산: ['Ulsan', 'Ulsan'], 세종: ['Sejong', 'Sejong'], 경기: ['Gyeonggi', 'Gyeonggi'], 강원: ['Gangwon', 'Gangwon'], 충북: ['Chungbuk', 'Chungbuk'], 충남: ['Chungnam', 'Chungnam'],
  전북: ['Jeonbuk', 'Jeonbuk'], 전남: ['Jeonnam', 'Jeonnam'], 경북: ['Gyeongbuk', 'Gyeongbuk'], 경남: ['Gyeongnam', 'Gyeongnam'], 제주: ['Jeju', 'Jeju'],
  '기간의 정함이 없는 근로계약': ['Hợp đồng không xác định thời hạn', 'Permanent contract'], '기간의 정함이 있는 근로계약': ['Hợp đồng có thời hạn', 'Fixed-term contract'],
  '기간의 정함이 없는 근로계약(시간(선택)제)': ['Bán thời gian, không xác định thời hạn', 'Part-time, permanent'], '기간의 정함이 있는 근로계약(시간(선택)제)': ['Bán thời gian, có thời hạn', 'Part-time, fixed-term'],
  국민연금: ['Hưu trí', 'National pension'], 고용보험: ['Bảo hiểm thất nghiệp', 'Employment insurance'], 산재보험: ['Bảo hiểm tai nạn lao động', 'Industrial accident insurance'], 건강보험: ['Bảo hiểm y tế', 'Health insurance'],
  '급여 협의': ['Lương thỏa thuận', 'Negotiable'], 최저임금: ['Lương cơ bản (tối thiểu)', 'Minimum wage'],
  서류: ['Hồ sơ', 'Documents'], 면접: ['Phỏng vấn', 'Interview'], 채용시까지: ['Đến khi tuyển đủ', 'Until filled'], 차량소지자: ['Có xe riêng', 'Own vehicle'], 운전면허증: ['Có bằng lái xe', "Driver's license"],
}
const UNIT: Record<string, Pair> = { 시급: ['Lương giờ', 'Hourly'], 일급: ['Lương ngày', 'Daily'], 일당: ['Lương ngày', 'Daily'], 월급: ['Lương tháng', 'Monthly'], 연봉: ['Lương năm', 'Yearly'] }
const AMT = '(\\d[\\d,]*(?:\\.\\d+)?)\\s*(만)?\\s*원'
const PAY = new RegExp(`^(시급|일급|일당|월급|연봉)\\s*${AMT}(?:\\s*~\\s*${AMT})?\\s*(이상)?$`)

/** 화면 언어(vi·en)로 바꾼 글자. 한국어 화면이거나 모르는 말이면 원문 그대로. */
export function krText(text: string, language: string): string {
  const s = text.trim(); if ((language !== 'vi' && language !== 'en') || !s) return text
  const i = language === 'vi' ? 0 : 1
  const p = PAY.exec(s)
  if (p) {
    const won = (n: string, man?: string) => new Intl.NumberFormat(language).format(Number(n.replace(/,/g, '')) * (man ? 10000 : 1))
    const lo = won(p[2], p[3]); const hi = p[4] ? won(p[4], p[5]) : ''
    return `${UNIT[p[1]][i]} ${p[6] ? (i ? 'from ' : 'từ ') : ''}${lo}${hi && hi !== lo ? ` ~ ${hi}` : ''} won`
  }
  const d = /^주\s*(\d)\s*일(?:\s*근무)?$/.exec(s); if (d) return i ? `${d[1]} days/week` : `${d[1]} ngày/tuần`
  const n = /^(\d+)\s*명$/.exec(s); if (n) return i ? n[1] : `${n[1]} người`
  if (TERMS[s]) return TERMS[s][i]
  const parts = s.split(/\s*,\s*/); return parts.length > 1 && parts.every((x) => TERMS[x]) ? parts.map((x) => TERMS[x][i]).join(', ') : text
}
