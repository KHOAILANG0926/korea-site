// 고용24 공고 수집기(수동 실행 — 정기 자동 수집 아님). 구인인증번호를 주면 공개 상세 화면을 읽어 등록 입구 항목(JSON 배열)으로 바꾼다.
// 원문 주소(URL)는 항목에 넣지 않는다(출처 이름 work24 + 구인인증번호만). 휴대폰·이메일은 고용24가 로그인 뒤에만 보여 주므로 읽지 않고, 공개된 채용 담당 전화만 쓴다.
// 사용: node scripts/crawl/work24.mjs K171112612140061 [...] > scripts/crawl/items/<이름>.json
import { pathToFileURL } from 'node:url'

const BASE = 'https://www.work24.go.kr/wk/a/b/1500/empDetailAuthView.do'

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
  // 전형방법: 위쪽 탭 이름표와 겹치므로 '접수 마감일' 바로 앞의 전형방법 칸만 읽는다
  const close = lines.indexOf('접수 마감일'); const sel = close > 0 ? lines.lastIndexOf('전형방법', close) : -1
  const opts = sel >= 0 ? lines.slice(sel + 1, close) : []
  // 선택하지 않은 방법은 바로 뒤에 '미제공'이 붙는다 → 그 둘은 뺀다
  const select = opts.filter((x, i) => x !== '미제공' && opts[i + 1] !== '미제공').join(', ')
  const region = (/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청북도|충청남도|전라북도|전북|전라남도|경상북도|경상남도|제주)\S*/.exec(address)?.[0] ?? '')
    .replace(/특별시|광역시|특별자치시|특별자치도/, '').replace('충청북도', '충북').replace('충청남도', '충남').replace('전라북도', '전북').replace('전라남도', '전남').replace('경상북도', '경북').replace('경상남도', '경남')
  const text = [
    title, `회사명: ${company}`, `근무지: ${address}`, `임금: ${wage}`, `모집 직종: ${job}`, count && `모집 인원: ${count}`,
    `고용형태: ${after('고용 형태')}`, `근무형태: ${after('근무 형태')}`,
    hours && `[근무 시간]\n${hours}`, duty.length && `[직무내용]\n${duty.join('\n')}`,
    permit && permit !== '-' && `고용허가제: ${permit}`,
    `사회보험: ${after('사회보험')}`, select && `전형방법: ${select}`,
    `접수 마감일: ${m ? `${m[1]}.${m[2]}.${m[3]}` : closeRaw}`, phone && `채용 담당자 전화번호: ${phone}`,
  ].filter(Boolean).join('\n')
  return { source: 'work24', source_id: wantedAuthNo, kind: 'job', title, company, address, region, price: wage, job, contact: phone, deadline, text }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const ids = process.argv.slice(2).filter((x) => /^K[A-Z0-9]{10,20}$/.test(x))
  if (!ids.length) { console.error('사용: node scripts/crawl/work24.mjs <구인인증번호> ...'); process.exit(2) }
  const items = []
  for (const id of ids) {
    const r = await fetch(`${BASE}?wantedAuthNo=${id}&infoTypeCd=VALIDATION&infoTypeGroup=tb_workinfoworknet`)
    if (!r.ok) { console.error(`${id}: HTTP ${r.status}`); process.exit(1) }
    const it = parseWork24(htmlLines(await r.text()), id)
    if (!it.title || !it.company) { console.error(`${id}: 제목·회사를 못 읽음(화면 구조 확인 필요)`); process.exit(1) }
    items.push(it)
  }
  process.stdout.write(JSON.stringify(items, null, 2) + '\n')
}
