// 고용24 공고 수집기(수동 실행 — 정기 자동 수집 아님). 구인인증번호를 주면 공개 상세 화면을 읽어 등록 입구 항목(JSON 배열)으로 바꾼다.
// 원문 주소(URL)는 항목에 넣지 않는다(출처 이름 work24 + 구인인증번호만). 휴대폰·이메일은 고용24가 로그인 뒤에만 보여 주므로 읽지 않고, 공개된 채용 담당 전화만 쓴다.
// 사용: node scripts/crawl/work24.mjs K171112612140061 [...] > scripts/crawl/items/<이름>.json
//       node scripts/crawl/work24.mjs --discover [--pages 1] [--limit 20]   (신규 공고 탐색: 최신 등록순 목록 → 상세 → 항목. 보내기는 send.mjs가 따로)
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const BASE = 'https://www.work24.go.kr/wk/a/b/1500/empDetailAuthView.do'
const LIST = 'https://www.work24.go.kr/wk/a/b/1200/retriveDtlEmpSrchList.do'
export const MAX_PAGES = 5, MAX_LIMIT = 50, PAGE_SIZE = 50, GAP_MS = 1500 // 한 번 실행 상한·요청 간격(출처 사이트에 부담 주지 않음)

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

const UA = { 'user-agent': 'Mozilla/5.0 (compatible; korea-site-collector)' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const num = (args, name, def, max) => { const i = args.indexOf(name); const v = i >= 0 ? Number(args[i + 1]) : def; return Number.isInteger(v) && v > 0 ? Math.min(v, max) : def }

// 고용24가 상세를 더 주지 않는 공고(삭제·게시 종료)의 안내 문구 — 이 문구일 때만 '출처 마감'으로 본다(그 밖의 실패는 마감으로 보지 않음).
export const GONE = '해당 구인인증번호의 상세 내역이 없습니다'
export const isGone = (html) => String(html).includes(GONE)

async function detail(id) {
  const r = await fetch(`${BASE}?wantedAuthNo=${id}&infoTypeCd=VALIDATION&infoTypeGroup=tb_workinfoworknet`, { headers: UA })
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const items = []
  if (args.includes('--discover')) {
    // 신규 공고 탐색: 최신 등록순 목록에서 번호만 모으고 상세를 하나씩 읽는다. 한 건 실패는 기록만 하고 다음 건으로(전체를 멈추지 않음).
    // 이미 등록된 공고는 등록 입구가 출처 번호(source_key)로 가린다(새로 만들지 않음).
    const pages = num(args, '--pages', 1, MAX_PAGES), limit = num(args, '--limit', 20, MAX_LIMIT)
    const ids = []
    for (let p = 1; p <= pages && ids.length < limit; p++) {
      const r = await fetch(`${LIST}?sortField=DATE&sortOrderBy=DESC&resultCnt=${PAGE_SIZE}&pageIndex=${p}`, { headers: UA })
      if (!r.ok) { console.error(`목록 ${p}쪽: HTTP ${r.status}`); process.exit(1) }
      const got = listIds(await r.text()); if (!got.length) break
      for (const id of got) if (!ids.includes(id) && ids.length < limit) ids.push(id)
      await sleep(GAP_MS)
    }
    const fail = []
    for (const id of ids) { const d = await detail(id); if (d.it) items.push(d.it); else fail.push(`${id}: ${d.error}`); await sleep(GAP_MS) }
    console.error(`탐색: 목록 번호 ${ids.length}건 → 항목 ${items.length}건, 읽기 실패 ${fail.length}건${fail.length ? `\n${fail.join('\n')}` : ''}`)
  } else if (args.includes('--recheck')) {
    // 이미 공개 중인 공고 다시 확인: 번호를 인자나 표준입력(한 줄에 하나)으로 받는다. 상세 한 건 실패는 기록만(마감으로 보지 않음).
    const given = args.filter((x) => /^K[A-Z0-9]{10,20}$/.test(x))
    const ids = (given.length ? given : (process.stdin.isTTY ? '' : readFileSync(0, 'utf8')).split(/\s+/).filter((x) => /^K[A-Z0-9]{10,20}$/.test(x))).slice(0, MAX_LIMIT)
    const results = [], fail = []
    for (const id of ids) { const d = await detail(id); if (d.gone || d.it) results.push({ id, ...d }); else fail.push(`${id}: ${d.error}`); await sleep(GAP_MS) }
    const out = recheckItems(results)
    if (out.abort) { console.error(`다시 확인: ${out.abort}`); process.exit(1) }
    items.push(...out.items)
    console.error(`다시 확인: ${ids.length}건 → 그대로 읽힘 ${results.filter((x) => x.it).length}건, 출처에서 없어짐 ${results.filter((x) => x.gone).length}건, 읽기 실패 ${fail.length}건${fail.length ? `\n${fail.join('\n')}` : ''}`)
  } else {
    const ids = args.filter((x) => /^K[A-Z0-9]{10,20}$/.test(x))
    if (!ids.length) { console.error('사용: node scripts/crawl/work24.mjs <구인인증번호> ... | --discover [--pages N] [--limit N] | --recheck [번호 ...](없으면 표준입력)'); process.exit(2) }
    for (const id of ids) { const d = await detail(id); if (!d.it) { console.error(`${id}: ${d.error}`); process.exit(1) } items.push(d.it) }
  }
  process.stdout.write(JSON.stringify(items, null, 2) + '\n')
}
