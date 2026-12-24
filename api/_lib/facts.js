// 커뮤니티 일자리의 정해진 칸(대표 2026-12-23 시안: 글마다 같은 형식). 수집기가 원문과 대조해 보낸 값을 모양·범위만 다시 확인해 담는다.
// 값은 언어와 상관없는 부호(요일 번호·시각·단위)라 화면이 보는 사람 언어로 보인다. 틀린 모양의 값은 그 칸만 버린다 — 지어내지 않음(화면은 '미기재').
// '식당 직원' = 식당인데 하는 일이 글에 없음, '직원 모집' = 하는 일이 글에 없거나 목록에 없는 일(대표 2026-12-24 수율) — 하는 일을 지어내지 않는다
export const JOB_KINDS = ['홀서빙', '주방 조리', '주방 보조', '카페 음료', '매장 직원', '공장 생산', '물류 창고', '청소', '호텔 객실 청소', '농장', '수산', '건설', '용접', '미용 네일', '배달', '사무', '통역 번역', '식당 직원', '직원 모집']
const PAY_RANGE = { hour: [8000, 60000], day: [50000, 600000], month: [500000, 12000000] }
const PAY_WORD = { hour: '시급', day: '일급', month: '월급' }
const TIME = /^(?:[01]\d|2[0-4]):[0-5]\d$/
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null)
const oneOf = (v, xs) => (xs.includes(v) ? v : null)
const str = (v, n) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, n) : null)
const daysOf = (v) => (Array.isArray(v) ? [...new Set(v.filter((d) => int(d, 1, 7)))].sort((a, b) => a - b) : [])
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)

function payOf(p) {
  if (!p || typeof p !== 'object') return null
  const tax = p.tax === true ? { tax: true } : {}
  const r = PAY_RANGE[p.unit]
  if (r && int(p.min, r[0], r[1])) return { unit: p.unit, min: p.min, ...(int(p.max, p.min + 1, r[1]) ? { max: p.max } : {}), ...tax }
  const note = oneOf(p.note, ['nego', 'minimum']); return note ? { note, ...tax } : null
}
const hoursOf = (v) => (Array.isArray(v) ? v : []).filter((h) => h && TIME.test(h.from ?? '') && (h.to === 'close' || TIME.test(h.to ?? ''))).slice(0, 6).map((h) => ({ days: daysOf(h.days), from: h.from, to: h.to }))

/** 수집기가 보낸 칸 → 저장할 칸. 직종이 목록에 없으면 null(칸 없는 글로 다룸). */
export function cleanFacts(raw) {
  if (!raw || typeof raw !== 'object' || !JOB_KINDS.includes(raw.kind)) return null
  const pay = payOf(raw.pay); const days = daysOf(raw.days); const hours = hoursOf(raw.hours)
  const station = str(raw.station, 30)
  const out = {
    v: 1, kind: raw.kind, station: station && /^[가-힣0-9·.()]+역$/.test(station) ? station : null, shop: str(raw.shop, 60), pay,
    days: days.length ? days : null, perWeek: int(raw.perWeek, 1, 7), hours: hours.length ? hours : null, start: date(raw.start), end: date(raw.end), minMonths: int(raw.minMonths, 1, 36),
    count: int(raw.count, 1, 200), gender: oneOf(raw.gender, ['female', 'male', 'any']), korean: oneOf(raw.korean, ['none', 'basic', 'mid', 'high']), topik: int(raw.topik, 1, 6), exp: oneOf(raw.exp, ['need', 'prefer', 'none']),
    contactBy: oneOf(raw.contactBy, ['ko', 'vi']), notes: Array.isArray(raw.notes) ? [...new Set(raw.notes.filter((n) => int(n, 0, 200) !== null))].slice(0, 8) : null,
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)))
}

/** 급여 글: 고용24와 같은 모양('시급 11,000원', '시급 11,000원 ~ 13,000원')이라 화면 언어·동 환산이 그대로 된다. */
export function payText(pay) {
  if (!pay) return ''
  if (pay.note) return pay.note === 'nego' ? '급여 협의' : '최저임금'
  const won = (n) => `${n.toLocaleString('en-US')}원`
  return `${PAY_WORD[pay.unit]} ${won(pay.min)}${pay.max ? ` ~ ${won(pay.max)}` : ''}`
}

const minutes = (h) => { if (h.to === 'close') return null; const m = (s) => +s.slice(0, 2) * 60 + +s.slice(3); const d = m(h.to) - m(h.from); return d > 0 ? d : d + 1440 }
/** 알바(시간제)인지: 원문에 알바라고 적혔거나, 적힌 시간이 하루 5시간 이하 또는 한 주 35시간 미만. 시간을 모르면 판단하지 않는다. */
export function isPart(f, text) {
  if (/알바|아르바이트|part[- ]?time|bán\s*thời\s*gian/iu.test(String(text ?? '').normalize('NFC'))) return true
  const mins = (f.hours ?? []).map(minutes); if (!mins.length || mins.some((x) => x === null)) return false
  if (Math.max(...mins) <= 300) return true
  const n = f.perWeek ?? f.days?.length; return !!n && f.hours.length === 1 && mins[0] * n < 35 * 60
}
