// 고용24 수집 공용 코드(한 곳) — 노트북·GitHub 수동 실행(scripts/crawl/*.mjs)과 Supabase 정기 수집(supabase/functions/work24-tick)이 같은 코드를 쓴다.
// Node·Deno 둘 다에서 돈다: node: 모듈·파일 읽기 없이 표준 fetch만 쓴다. 명령줄 부분은 scripts/crawl/에 남는다.
const BASE = 'https://www.work24.go.kr/wk/a/b/1500/empDetailAuthView.do'
const LIST = 'https://www.work24.go.kr/wk/a/b/1200/retriveDtlEmpSrchList.do'
// 한 번 실행 상한·요청 간격(출처 사이트에 부담 주지 않음 — 간격은 줄이지 않는다). 대량 수집(대표 2026-12-14 「고용24 전체 채용공고 수집」):
// 목록은 등록일 하루씩 끝 쪽까지(평일 하루 약 6,000건 = 120쪽 안팎, 등록일 조건이면 깊은 쪽도 읽힘 [2026-12-14 직접 확인]), 상세는 한 번에 최대 3,000건(1.5초 간격 약 75분).
export const MAX_DAYS = 7, MAX_PAGES = 200, MAX_READ = 3000, PAGE_SIZE = 50, GAP_MS = 1500

const SIDO = [['서울', '서울'], ['부산', '부산'], ['대구', '대구'], ['인천', '인천'], ['광주', '광주'], ['대전', '대전'], ['울산', '울산'], ['세종', '세종'], ['경기', '경기'], ['강원', '강원'],
  ['충청북|충북', '충북'], ['충청남|충남', '충남'], ['전라북|전북', '전북'], ['전라남|전남', '전남'], ['경상북|경북', '경북'], ['경상남|경남', '경남'], ['제주', '제주']].map(([k, v]) => [new RegExp(`^(?:${k})`), v])

/** 목록 화면 HTML → 고용24 직접 등록 공고의 구인인증번호(나온 순서, 중복 없음). 다른 정보제공처 공고(KJ…·KEC… 등 외부 사이트 글)는 뺀다. */
export function listIds(html) {
  const seen = new Set()
  for (const m of String(html).matchAll(/wantedAuthNo=(K[A-Z0-9]{10,20})/g)) if (/^K\d{15}$/.test(m[1])) seen.add(m[1])
  return [...seen]
}

/** 상세 화면 HTML → 줄 목록(태그·스크립트 제거) */
export function htmlLines(html) {
  const text = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  return text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** 상세 화면 줄 목록 → 등록 입구 항목. 표의 '이름표 다음 줄 = 값' 구조를 읽는다. 못 읽은 칸은 비운다(추정해 채우지 않음). */
export function parseWork24(lines, wantedAuthNo) {
  const after = (label, from = 0) => { const i = lines.indexOf(label, from); return i >= 0 ? lines[i + 1] ?? '' : '' }
  const top = lines.indexOf('채용정보 상세')
  const company = after('기업명') || ''
  // 제목: 상단 '채용정보' 다음의 회사 이름 줄 바로 뒤(기업정보 줄은 건너뜀)
  let title = ''
  for (let i = top; i >= 0 && i < lines.length - 1; i++) if (lines[i] === company && lines[i + 1] !== '조회수') { title = lines[i + 1]; break }
  const wage = after('임금 조건').replace(/\s*이하$/, '').replace(/\s+/g, ' ')
  // 임금 바로 아래 괄호 줄(예: '(기본급 기준 상여금 별도 : 120%)')은 원문 글자 그대로 본문 임금 줄에 붙인다 — 대표 금액(price)은 그대로.
  const wageNote = (() => { const i = lines.indexOf('임금 조건'); const v = i >= 0 ? lines[i + 2] ?? '' : ''; return /^\(.+\)$/.test(v) ? v : '' })()
  const address = after('근무 예정지')
  const job = after('모집 직종')
  const count = after('모집 인원')
  const phone = after('전화번호')
  const closeRaw = after('접수 마감일')
  const m = /(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})/.exec(closeRaw)
  const deadline = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : /상시/.test(closeRaw) ? 'always' : '' // '채용시까지' 등은 원문 글자 그대로(text의 접수 마감일 줄) — 등록 입구가 보존
  const s = lines.indexOf('직무내용'); const e = lines.indexOf('더보기', s)
  const duty = s >= 0 && e > s ? lines.slice(s + 1, e) : []
  const hours = (() => { const i = lines.indexOf('상세 근무시간'); const j = lines.indexOf('교대제', i); return i >= 0 && j > i ? lines.slice(i + 1, j).join('\n') : '' })()
  const permit = after('고용허가제')
  // 우대 칸(외국어·우대조건·기타): 화면 공통 메뉴가 아니라 이 공고 표의 칸만(마지막 이름표 다음 줄). '-'는 미기재.
  const pref = ['외국어 능력', '우대조건', '기타 우대사항'].map((k) => { const i = lines.lastIndexOf(k); const v = i >= 0 ? lines[i + 1] ?? '' : ''; return v && v !== '-' ? `${k}: ${v}` : '' }).filter(Boolean)
  // 전형방법: 위쪽 탭 이름표와 겹치므로 '접수 마감일' 바로 앞의 전형방법 칸만 읽는다
  const close = lines.indexOf('접수 마감일'); const sel = close > 0 ? lines.lastIndexOf('전형방법', close) : -1
  const opts = sel >= 0 ? lines.slice(sel + 1, close) : []
  // 선택하지 않은 방법은 바로 뒤에 '미제공'이 붙는다 → 그 둘은 뺀다
  const select = opts.filter((x, i) => x !== '미제공' && opts[i + 1] !== '미제공').join(', ')
  // 시·도 짧은 이름(서울·경기·충북 …). 목록에 없는 앞말이면 비운다(추정하지 않음).
  const region = SIDO.find(([re]) => re.test(address))?.[1] ?? ''
  const text = [
    title, `회사명: ${company}`, `근무지: ${address}`, `임금: ${wage}${wageNote ? ` ${wageNote}` : ''}`, `모집 직종: ${job}`, count && `모집 인원: ${count}`,
    `고용형태: ${after('고용 형태')}`, `근무형태: ${after('근무 형태')}`,
    hours && `[근무 시간]\n${hours}`, duty.length && `[직무내용]\n${duty.join('\n')}`,
    ...pref, permit && permit !== '-' && `고용허가제: ${permit}`,
    `사회보험: ${after('사회보험')}`, select && `전형방법: ${select}`,
    `접수 마감일: ${m ? `${m[1]}.${m[2]}.${m[3]}` : closeRaw}`, phone && `채용 담당자 전화번호: ${phone}`,
  ].filter(Boolean).join('\n')
  return { source: 'work24', source_id: wantedAuthNo, kind: 'job', title, company, address, region, price: wage, job, contact: phone, deadline, text }
}

/** 한국 시간 기준 오늘부터 n일(최근 날 먼저) → 'YYYYMMDD' 목록 */
export function kstDays(n, now = Date.now()) {
  return Array.from({ length: n }, (_, i) => new Date(now + 9 * 36e5 - i * 864e5).toISOString().slice(0, 10).replace(/-/g, ''))
}
/** 등록일 하루의 목록 쪽 주소(최신 등록순) */
export const listUrl = (day, page) => `${LIST}?sortField=DATE&sortOrderBy=DESC&resultCnt=${PAGE_SIZE}&pageIndex=${page}&regDateStdt=${day}&regDateEndt=${day}`
const ID_RE = /^K[A-Z0-9]{10,20}$/
/** 표준입력·인자에서 구인인증번호만(순서 유지, 중복 없음) */
export const readIds = (text) => [...new Set(String(text).split(/\s+/).filter((x) => ID_RE.test(x)))]

export const UA = { 'user-agent': 'Mozilla/5.0 (compatible; korea-site-collector)' }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 고용24가 상세를 더 주지 않는 공고의 안내 문구 — 이 문구일 때만 '출처 마감'으로 본다(그 밖의 실패는 마감으로 보지 않음).
// ① 삭제·게시 종료 ② 접수 마감 시간이 지남(상세 대신 알림창만 주는 화면 — 2026-12-15 운영 읽기 1,000건 중 1건 [직접 확인]).
export const GONE = '해당 구인인증번호의 상세 내역이 없습니다'
export const CLOSED = '접수마감시간이 지난 채용공고입니다'
export const isGone = (html) => { const h = String(html); return h.includes(GONE) || h.includes(CLOSED) }

export async function detail(id, f = fetch) {
  const r = await f(`${BASE}?wantedAuthNo=${id}&infoTypeCd=VALIDATION&infoTypeGroup=tb_workinfoworknet`, { headers: UA })
  if (!r.ok) return { error: `HTTP ${r.status}` }
  const html = await r.text()
  if (isGone(html)) return { gone: true }
  const it = parseWork24(htmlLines(html), id)
  return !it.title || !it.company ? { error: '제목·회사를 못 읽음(화면 구조 확인 필요)' } : { it }
}

// 다시 확인 결과 → 등록 입구로 보낼 항목. 상세가 없어진 공고는 '출처 마감'(입구가 마감 처리, 지우지 않음), 읽힌 공고는 그대로(입구가 마감일 갱신·원문 바뀜을 센다).
// 한 번에 절반 넘게 '없어짐'이면 출처 장애로 보고 아무것도 마감하지 않는다(잘못된 일괄 마감 방지).
export function recheckItems(results) {
  const gone = results.filter((x) => x.gone).length
  if (results.length >= 4 && gone * 2 > results.length) return { abort: `없어짐 ${gone}/${results.length}건 — 출처 장애 의심, 마감 처리하지 않음` }
  return { items: results.map((x) => (x.gone ? { source: 'work24', source_id: x.id, status: 'closed' } : x.it)).filter(Boolean) }
}

// ---- 이미 등록한 번호 건너뛰기(known) ----
export const CHECK_BATCH = 200 // 입구 한 번에 묻는 번호 수(입구 상한과 같음)

/** 번호 목록 → 이미 등록된 번호를 뺀 목록(순서 유지). ask(묶음) → 그 묶음 중 등록된 번호 배열 */
export async function unknownIds(ids, ask, n = Infinity) {
  const out = []; let known = 0
  for (let i = 0; i < ids.length && out.length < n; i += CHECK_BATCH) {
    const part = ids.slice(i, i + CHECK_BATCH); const have = new Set(await ask(part)); known += have.size
    for (const id of part) if (!have.has(id) && out.length < n) out.push(id)
  }
  return { ids: out, known }
}

// ---- 다시 확인할 공개 공고 번호(open-ids) ----
export const MAX_RECHECK = 3000, PAGE = 1000, MAX_OPEN = 300000
export function openIdsUrl(base) {
  return `${String(base).trim().replace(/\/+$/, '')}/rest/v1/listings?select=sid:attrs-%3E%3Esource_id&attrs-%3E%3Esource=eq.work24&kind=eq.job&order=id.asc&limit=${PAGE}`
}
export function pickRotating(ids, n, hour = Math.floor(Date.now() / 36e5)) {
  const all = [...new Set(ids.filter((x) => /^K[A-Z0-9]{10,20}$/.test(x)))]
  if (all.length <= n) return all
  const start = (hour * n) % all.length
  return Array.from({ length: n }, (_, i) => all[(start + i) % all.length])
}

// ---- 위치 다시 찾기(retry) ----
/** call(n) → 입구 응답의 retry 결과. 진척(찾음·못 찾음 확정)이 없거나 고를 것이 없으면 멈춘다. */
export async function retryAll(call, max = 1000) {
  const t = { picked: 0, located: 0, published: 0, not_found: 0, still_failed: 0, kakao: 0, google: 0, reused: 0, upstream: {} }
  while (t.picked < max) {
    const r = await call(Math.min(50, max - t.picked))
    for (const k of Object.keys(t)) if (k !== 'upstream') t[k] += r[k] ?? 0
    for (const [k, v] of Object.entries(r.upstream ?? {})) t.upstream[k] = (t.upstream[k] ?? 0) + v
    if (!r.picked || !(r.located + r.not_found)) break
  }
  return t
}
