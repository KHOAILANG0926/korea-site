// 일자리 목록·상세가 같이 쓰는 읽기: 직무 종류(대표 그림 칸)와 원문 '항목: 값' 줄.
// 화면만 위한 읽기다 — 공개 판정·저장 값은 바꾸지 않는다.
import type { Listing } from '../data/types'
import { KIND_NAMES } from './jobWords.mjs'

/** 직무 종류: 대표 그림 칸에 쓴다. 앞에 있는 것이 먼저(용접이 생산보다, 식당이 판매보다 먼저). */
export const JOB_CATEGORIES = [
  { id: 'weld', icon: '🔥', re: /용접|제관|배관/ },
  { id: 'build', icon: '🏗️', re: /건설|건축|철근|목수|형틀|타일|미장|비계|토목|조적|도배|인테리어/ },
  { id: 'farm', icon: '🌾', re: /농업|농장|농작|축산|양돈|양계|낙농|비닐하우스|과수|원예|버섯|재배/ },
  { id: 'fish', icon: '🐟', re: /어선|어업|양식|수산|선원|어촌/ },
  { id: 'food', icon: '🍳', re: /음식|주방|조리|식당|요리|서빙|카페|제빵|외식/ },
  { id: 'care', icon: '🤝', re: /요양|간병|돌봄|보육/ },
  { id: 'clean', icon: '🧹', re: /청소|미화|세탁|세척/ },
  { id: 'logistics', icon: '🚚', re: /물류|택배|상하차|배송|배달|운전|지게차|창고|운송|화물/ },
  { id: 'factory', icon: '🏭', re: /생산|제조|조립|가공|기계|조작|포장|검사|사출|도장|주조|공장|라인|프레스|금속|봉제/ },
] as const
export type JobCategory = (typeof JOB_CATEGORIES)[number]['id'] | 'other'

export function jobCategory(l: Pick<Listing, 'title' | 'attrs'>): { id: JobCategory; icon: string } {
  const ex = (l.attrs?.extracted ?? {}) as { job?: unknown }
  const text = `${typeof ex.job === 'string' ? ex.job : ''} ${l.title}`
  const c = JOB_CATEGORIES.find((x) => x.re.test(text))
  return c ? { id: c.id, icon: c.icon } : { id: 'other', icon: '💼' }
}

/** 회사 이름: 등록 때 읽은 칸(attrs.company)만. 없으면 빈 글자(지어내지 않음). */
export const companyOf = (l: Pick<Listing, 'attrs'>): string => (typeof l.attrs?.company === 'string' ? l.attrs.company : '')

/** 원문의 '항목: 값' 줄과 '[묶음]' 아래 줄들. 같은 항목이 두 번 나오면 처음 것. */
/** '항목: 값' 줄. 한글 항목은 12자까지, 번역된 글(베트남어 등 라틴 글자 + 성조)은 32자까지 항목으로 본다. */
const KV = /^([가-힣A-Za-z ]{2,12}|[\p{Script=Latin} ]{2,32}):\s*(.+)$/u

export function jobFacts(desc: string): Record<string, string> {
  const out: Record<string, string> = {}; let group = ''; const lines = desc.split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim(); if (!line) continue
    const g = line.match(/^\[([^\]]{1,20})\]$/)
    if (g) { group = g[1].trim(); continue }
    const m = line.match(KV)
    if (m) { group = ''; const k = m[1].trim(); if (!(k in out)) out[k] = m[2].trim(); continue }
    if (group) out[`[${group}]`] = out[`[${group}]`] ? `${out[`[${group}]`]}\n${line}` : line
  }
  return out
}

/** 상세요강을 읽기 쉬운 묶음으로 나눈다(글자는 그대로, 순서도 그대로): '항목: 값' 줄은 표, '[묶음]' 아래는 소제목+목록, 나머지는 문단.
 *  첫 줄이 제목과 같으면 위 머리에 이미 있으니 뺀다. */
export type DescBlock = { type: 'kv'; rows: [string, string][] } | { type: 'group'; title: string; items: string[] } | { type: 'text'; lines: string[] }
export function descBlocks(desc: string, title = ''): DescBlock[] {
  const out: DescBlock[] = []; const lines = desc.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  if (lines[0] && lines[0] === title.trim()) lines.shift()
  let group: { type: 'group'; title: string; items: string[] } | null = null
  const last = () => out[out.length - 1]
  for (const line of lines) {
    const g = line.match(/^\[([^\]]{1,20})\]$/)
    if (g) { group = { type: 'group', title: g[1].trim(), items: [] }; out.push(group); continue }
    const m = line.match(KV)
    if (m) { group = null; const b = last(); if (b?.type === 'kv') b.rows.push([m[1].trim(), m[2].trim()]); else out.push({ type: 'kv', rows: [[m[1].trim(), m[2].trim()]] }); continue }
    const item = line.replace(/^[-•·*]\s*/, '')
    if (group) { group.items.push(item); continue }
    const b = last(); if (b?.type === 'text') b.lines.push(line); else out.push({ type: 'text', lines: [line] })
  }
  return out
}

/** 알바인지 직장인지 나누는 한 곳(대표 2026-12-25 "치킨집은 알바, 공장은 알바가 거의 없다"). 모든 공고가 둘 중 하나다. 위에서부터 먼저 맞는 것:
 *  ① 등록자가 고른 값 ② 글에 적힌 말(고용형태 시간제, 제목·직무의 알바·파트타임·làm thêm → 알바 / 고용형태 정규·상용·기간의 정함이 없는 → 직장)
 *  ③ 월급·연봉이면 직장 ④ 식당·카페·매장·배달·청소 같은 가게 일은 알바 ⑤ 무슨 일인지 안 적힌 글('직원 모집')은 시급·일급이면 알바 ⑥ 공장·농장·건설 등 나머지는 직장. */
const PART_RE = /시간\s*\(?선택\)?\s*제|시간제|단시간|아르바이트|알바|파트\s?타임|part[- ]?time|làm\s+thêm|bán\s+thời\s+gian/i
const SHOP_KINDS = ['홀서빙', '주방 조리', '주방 보조', '카페 음료', '매장 직원', '식당 직원', '배달', '청소', '미용 네일']
const KIND_BY_VI = new Map(Object.entries(KIND_NAMES).map(([ko, [vi]]) => [vi, ko]))
export function isPartTime(l: Pick<Listing, 'title' | 'desc' | 'attrs'>): boolean {
  if (l.attrs?.employ === 'part' || l.attrs?.employ === 'full') return l.attrs.employ === 'part'
  const form = jobFacts(l.desc ?? '')['고용형태'] ?? ''; const ex = (l.attrs?.extracted ?? {}) as { job?: unknown }
  if (PART_RE.test(form) || PART_RE.test(`${l.title} ${typeof ex.job === 'string' ? ex.job : ''}`.normalize('NFC'))) return true
  if (/정규|상용|기간의 정함/.test(form)) return false
  const f = l.attrs?.facts as { kind?: string; pay?: { unit?: string } } | undefined; const unit = f?.pay?.unit ?? l.attrs?.wageUnit
  if (unit === 'month' || unit === 'year') return false
  const kind = f?.kind ?? KIND_BY_VI.get(l.title.split(' – ')[0]) ?? '' // 정해진 칸이 없는 글은 제목 앞의 직종 이름으로
  return SHOP_KINDS.includes(kind) || (kind === '직원 모집' && (unit === 'hour' || unit === 'day'))
}
/** 시각 하나: '08:30' '09시' '(오후) 5시 00분'. '3시간' 같은 길이는 시각이 아니다. */
const CLOCK = '\\(?(오전|오후)?\\)?\\s*([01]?\\d|2[0-4])\\s*(?::\\s*([0-5]\\d)|시(?!간)(?:\\s*([0-5]?\\d)\\s*분)?)'
const CLOCK_RANGE = new RegExp(`${CLOCK}\\s*[~\\-–]\\s*${CLOCK}`)
/** 근무시간: 원문의 '근무시간' 칸, 없으면 본문에 처음 나오는 시간 범위('13:00~16:00' '09시~18시'). 없으면 빈 글자(지어내지 않음). */
export function workTime(desc: string): string {
  const f = jobFacts(desc); const lines = (f['근무시간'] ?? f['[근무 시간]'] ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
  if (!lines.length) { const m = CLOCK_RANGE.exec(desc); return m ? clockText(m) : '' }
  // 칸의 첫 줄에 시간 말고 다른 글자도 있으면 그대로. 2교대처럼 시간만 적힌 줄이 이어지면 모두 보인다
  const only = (x: string) => { const m = CLOCK_RANGE.exec(x); return m && m[0].trim() === x ? clockText(m) : '' }
  if (!only(lines[0])) return lines[0]
  const end = lines.findIndex((x) => !only(x)); return lines.slice(0, end < 0 ? undefined : end).map(only).join(', ')
}
function clockText(m: RegExpExecArray): string {
  const hh = (ap: string | undefined, h: string) => String(ap === '오후' && +h < 12 ? +h + 12 : +h).padStart(2, '0'); const mm = (a?: string, b?: string) => (a ?? b ?? '0').padStart(2, '0')
  // '9시~6시'처럼 오전·오후 없이 끝이 더 이르면 저녁인지 새벽인지 알 수 없으므로 적힌 글자 그대로
  if (m[0].includes('시') && !m[1] && !m[5] && +m[6] <= +m[2]) return m[0].trim()
  return `${hh(m[1], m[2])}:${mm(m[3], m[4])}~${hh(m[5], m[6])}:${mm(m[7], m[8])}`
}
/** 근무 요일 글자(원문 '근무형태' 칸, 예: 주 5일 근무 → 주 5일). */
export const workDays = (desc: string): string => (jobFacts(desc)['근무형태'] ?? '').replace(/\s*근무$/, '')

/** 전화로 걸 수 있는 번호(숫자 9~11자리)만. 없으면 빈 글자. */
export function phoneOf(l: Pick<Listing, 'attrs'>): string {
  const ex = (l.attrs?.extracted ?? {}) as { contact?: unknown }; const c = typeof ex.contact === 'string' ? ex.contact : ''
  const m = c.match(/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/); return m ? m[0].replace(/[.\s]/g, '-') : ''
}

/** 번역된 상세요강에서 원래 항목 이름(한국어 키)별 번역 값을 뽑는다. 원문과 번역의 줄(빈 줄 뺌)이 하나씩 맞을 때만 — 안 맞으면 빈 값(원문을 그대로 쓴다, 지어내지 않음). */
export function translatedFacts(orig: string, tr: string): Record<string, string> {
  const a = orig.split(/\r?\n/).map((x) => x.trim()).filter(Boolean); const b = tr.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
  if (a.length !== b.length) return {}
  const out: Record<string, string> = {}
  a.forEach((line, i) => { const m = line.match(KV); const n = b[i].match(KV); if (m && n && !(m[1].trim() in out)) out[m[1].trim()] = n[2].trim() })
  return out
}

/** 위 칸(근무조건·모집조건 등)에 이미 보인 '항목: 값' 줄을 상세요강에서 뺀 글. 번역문은 원문과 줄이 하나씩 맞을 때 같은 자리의 줄을 빼고, 안 맞으면 그대로 둔다. title: 원문 첫 줄이 제목과 같으면 번역문에서도 그 줄을 뺀다(번역 글자가 제목과 조금 달라 두 번 보이던 것). */
export function descRest(orig: string, shown: string[], tr?: string, title = ''): string {
  const split = (x: string) => x.split(/\r?\n/).map((y) => y.trim()).filter(Boolean); const a = split(orig); const b = tr === undefined ? a : split(tr)
  if (a.length !== b.length) return tr ?? orig
  return b.filter((_, i) => { const m = a[i].match(KV); return !(m && shown.includes(m[1].trim())) && !(i === 0 && a[0] === title.trim()) }).join('\n')
}

/** 휴대폰 번호(문자를 받을 수 있는 010 등)일 때만 — 일반 전화(02·031 등)는 문자를 못 받으므로 빈 값. */
export const mobileOf = (phone: string) => (/^01[016789]/.test(phone.replace(/\D/g, '')) ? phone.replace(/\D/g, '') : '')

/** 문자 보내기 링크: 한국어가 서툰 구직자를 위해 한국어 문의 문장을 미리 채운다(받는 사람은 한국 사업주). */
export function smsLink(mobile: string, title: string): string {
  const body = `안녕하세요. 구인 공고 「${title}」 보고 연락드립니다. 베트남 사람이라 한국어가 서툴러 문자로 문의드립니다. 지원할 수 있을까요?`
  return `sms:${mobile}?&body=${encodeURIComponent(body)}`
}
