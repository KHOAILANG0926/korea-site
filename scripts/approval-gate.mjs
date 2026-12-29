// 승인 자동 판정·자동 병합(CLAUDE.md 8절 ①~⑤). JOBI `scripts/decision-approval-gate.mjs`(2026-12-10 기준)의 판정 함수를 **그대로 가져와** 쓴다 —
// 워크플로 판정(workflowGeneralChange·secretScope·withoutSimpleSecretRefs …)·내용 신호(CONTENT_SIGNALS)·주소 위장(@ 포함)·Lee 승인 판정(leeApprovedAt)은 JOBI 코드 그대로이고,
// 저장소가 달라 import할 수 없어 복사했다(JOBI 판정이 바뀌면 이 복사본을 같은 PR에서 맞춘다). JOBI 전용 부분(앱 화면·공고 정책 데이터·ops SQL·의존성·덧대기 등록부·GitHub App 토큰)은 가져오지 않았다.
// 판정: 하나라도 해당하면 Lee의 현재 커밋 Approve가 있어야 병합하고, 해당이 없으면 필수 검사(checks·deploy) 통과 뒤 자동 병합한다.
// 승인 요청은 필수 검사가 모두 통과한 뒤에만 한다. 변경 내용을 못 받은 것은 위험이 아니라 대기다(승인 요청 아님). 새 승인 시스템은 없다(기존 GitHub Approve·ci·deploy).
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { linkedIssues, itemKey, taskHold } from './work-group.mjs'

export const OWNER = 'KHOAILANG0926'
const STATUS_WORKFLOW_PATH = /^\.github\/workflows\/status-[^/]*\.ya?ml$/
const RESERVED_KEYS = /^$/ // (workflowSafeChange 전용 — 가져오지 않음)

// ===== JOBI 복사(워크플로 판정) =====
const stripComments = (t) => String(t ?? '').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
export function workflowPrivileged(text) {
  const t = stripComments(text)
  // pull_request_target(Lee 2026-11-23 지시): 기준 저장소 권한·열쇠 맥락에서 도는 트리거라 권한 설정과 상관없이 고권한으로 본다.
  return /\bpull_request_target\b/.test(t) || /^\s*environment\s*:/m.test(t) || /^\s*permissions\s*:\s*write-all\b/m.test(t) || /^\s*[A-Za-z-]+\s*:\s*write\b/m.test(t)
    || /\bsecrets\.(?!GITHUB_TOKEN\b)[A-Za-z0-9_]+/.test(t) || /\bsecrets\s*:\s*inherit\b/.test(t) || /self-hosted/.test(t)
}
function indentOf(l) { return l.length - l.trimStart().length }
function blocksOf(text, keyRe) {
  const lines = stripComments(text).split('\n'), out = []
  for (let i = 0; i < lines.length; i++) {
    if (!keyRe.test(lines[i])) continue
    const base = indentOf(lines[i]), block = [lines[i].trim()]
    for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || indentOf(lines[j]) > base); j++) if (lines[j].trim() !== '') block.push(lines[j].trim())
    out.push(block.join('\n'))
  }
  return out
}
export function workflowBoundary(text) {
  const t = stripComments(text)
  const lineList = (re) => t.split('\n').filter((l) => re.test(l)).map((l) => l.trim().replace(/\s+#.*$/, ''))
  return JSON.stringify([
    blocksOf(text, /^(?:on|"on")\s*:/), blocksOf(text, /^\s*permissions\s*:/),
    lineList(/^\s*(?:-\s+)?(?:environment|runs-on|uses)\s*:/), [...new Set([...t.matchAll(/\bsecrets\.[A-Za-z0-9_]+|\bsecrets\s*:\s*inherit\b/g)].map((m) => m[0]))].sort(),
  ])
}
// ⑭ 비밀키 접근 범위(대표 2026-12-10): 잡·단계마다 어떤 비밀키를 받는지. 워크플로 전체(env) '*', 잡 단위 'job|*', 단계 'job|id 또는 name 또는 #순번'.
//    같은 단계가 이미 받던 비밀키를 다시 쓰는 것은 범위가 같고, 새 비밀키·새 단계·다른 잡으로 옮김·잡/워크플로 단위로 넓힘은 범위 확대다.
export function secretScope(text) {
  const scope = {}, add = (k, names) => { for (const n of names) (scope[k] ??= new Set()).add(n) }
  let inJobs = false, job = '*', stepIndent = -1, step = null, n = 0
  for (const raw of stripComments(text).split('\n')) {
    if (!raw.trim()) continue
    const ind = indentOf(raw), line = raw.trim()
    if (ind === 0) { inJobs = /^jobs\s*:/.test(line); job = '*'; step = null; stepIndent = -1 }
    else if (inJobs && ind === 2 && /^[A-Za-z0-9_-]+\s*:\s*$/.test(line)) { job = line.replace(/\s*:\s*$/, ''); step = null; stepIndent = -1; n = 0 }
    else if (inJobs && /^-\s/.test(line) && (stepIndent < 0 || ind === stepIndent) && job !== '*') { stepIndent = ind; step = `#${++n}` }
    else if (step && ind <= stepIndent) { step = null; stepIndent = -1 }
    if (step) { const k = line.replace(/^-\s+/, '').match(/^(id|name)\s*:\s*['"]?(.+?)['"]?\s*$/); if (k && step.startsWith('#')) step = `${k[1]}:${k[2]}` }
    const names = secretNames(line); if (/\bsecrets\s*:\s*inherit\b/.test(line)) names.add('(inherit)')
    if (names.size) add(job === '*' ? '*' : `${job}|${step ?? '*'}`, names)
  }
  return JSON.stringify(Object.keys(scope).sort().map((k) => [k, [...scope[k]].sort()]))
}
// 비밀값 말고 다른 고권한(환경 열쇠·쓰기 권한·pull_request_target·secrets: inherit·자체 실행기)은 어떤 수정이든 대표 승인으로 둔다.
export function workflowPrivilegedBeyondSecrets(text) {
  const t = stripComments(text)
  return /\bpull_request_target\b/.test(t) || /^\s*environment\s*:/m.test(t) || /^\s*permissions\s*:\s*write-all\b/m.test(t) || /^\s*[A-Za-z-]+\s*:\s*write\b/m.test(t)
    || /\bsecrets\s*:\s*inherit\b/.test(t) || /self-hosted/.test(t)
}
// 단순 비밀키 참조 줄 = 단계 env의 'NAME: ${{ secrets.X }}' 한 줄(값이 비밀키 하나뿐). 이 줄을 뺀 나머지(실행 명령·인자·조건·순서)가 그대로여야
// '기존 비밀키의 단순 재참조'다(대표 2026-12-10 정정: 같은 비밀키·같은 단계라도 실행 명령의 의미가 바뀌면 대표 승인).
const SIMPLE_SECRET_REF = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*:\s*['"]?\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}['"]?\s*$/
export function withoutSimpleSecretRefs(text) {
  return stripComments(text).split('\n').filter((l) => l.trim() && !SIMPLE_SECRET_REF.test(l)).map((l) => l.replace(/\s+$/, '')).join('\n')
}

// 필수 검사 구성: 이 이름의 검사(잡 id·잡 name)를 정의하는 워크플로는 이름과 상관없이 실제 정의로 판정한다(병합 조건·승인 게이트 구성 — 바꾸면 Lee 승인).
export const REQUIRED_CHECK_NAMES = ['checks', 'deploy', 'approval-gate']
export function workflowDefinesRequiredCheck(text) {
  const names = new Set()
  for (const l of stripComments(text).split('\n')) {
    const id = l.match(/^ {2}([A-Za-z0-9_-]+):\s*$/), nm = l.match(/^ {4}name:\s*['"]?([^'"#]+?)['"]?\s*(?:#.*)?$/)
    if (id) names.add(id[1]); if (nm) names.add(nm[1].trim())
  }
  return REQUIRED_CHECK_NAMES.some((n) => names.has(n))
}

// 내용을 받지 못해도 바뀐 줄 자체가 경계(트리거·권한·환경·실행기·외부 액션·비밀값·실행 조건)를 건드리면 조회 실패가 아니라 바로 승인 대상이다.
const BOUNDARY_LINE = /^\s*(?:-\s+)?(?:on|"on"|permissions|environment|runs-on|uses|secrets|schedule|cron|workflow_dispatch|workflow_run|workflow_call|pull_request(?:_target)?|push|branches|types|if|id-token|contents|actions|checks|statuses|packages|issues|pull-requests|deployments)\s*:|\bsecrets\s*:\s*inherit/
// 비밀키 참조 줄(secrets.X): 내용을 받지 못하면 바로 승인 대상, 내용이 있으면 단계별 접근 범위(secretScope)로 판정한다(⑭).
const SECRET_LINE = /\bsecrets\./
const UNTRUSTED_EXPR = /\$\{\{[^}]*\b(?:github\.event|github\.head_ref|github\.actor|inputs)\b/
// 결과: 'safe' | 'manual' | 'unknown'(내용을 받지 못함). f는 PR 파일 항목, wf는 {base, head} 전체 내용.
export function workflowGeneralChange(f, wf) {
  const name = f?.filename ?? ''
  if (!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(name) || f.status !== 'modified' || f.previous_filename || STATUS_WORKFLOW_PATH.test(name)) return 'manual'
  if (typeof f.patch !== 'string') return 'unknown'
  const changed = f.patch.split('\n').filter((l) => /^[+-]/.test(l) && !/^(?:\+\+\+|---)/.test(l)).map((l) => l.slice(1))
  if (!changed.length) return 'manual'
  if (changed.some((l) => UNTRUSTED_EXPR.test(l) || BOUNDARY_LINE.test(l))) return 'manual'
  if (typeof wf?.base !== 'string' || typeof wf?.head !== 'string') return changed.some((l) => SECRET_LINE.test(l)) ? 'manual' : 'unknown'
  if (workflowBoundary(wf.base) !== workflowBoundary(wf.head)) return 'manual'
  // ⑭ 비밀키 접근 범위가 넓어지면(새 비밀키·다른 단계/잡·워크플로 단위) 대표 승인. 비밀키를 받는 워크플로(고권한)는 실행 명령·인자 변경이면 대표 승인이고,
  //    자동은 같은 단계가 이미 받던 비밀키를 단순 참조 줄로 다시 받는 것(그 밖의 줄은 그대로)뿐이다.
  if (secretScope(wf.base) !== secretScope(wf.head)) return 'manual'
  if (workflowPrivilegedBeyondSecrets(wf.base) || workflowPrivilegedBeyondSecrets(wf.head)) return 'manual'
  if ((workflowPrivileged(wf.base) || workflowPrivileged(wf.head)) && withoutSimpleSecretRefs(wf.base) !== withoutSimpleSecretRefs(wf.head)) return 'manual'
  if (workflowDefinesRequiredCheck(wf.base) || workflowDefinesRequiredCheck(wf.head)) return 'manual'
  return 'safe'
}


// ===== JOBI 복사(내용 신호·주소 위장·비밀키 참조·Lee 승인) =====
export const CONTENT_SIGNALS = [
  ['DB 권한·보안 설정', /\b(?:create|alter|drop)\s+(?:or\s+replace\s+)?(?:policy|role|user|extension)\b|row\s+level\s+security|\b(?:grant|revoke)\s+\w|security\s+definer|\bauth\.(?:users|uid\(|jwt\(|role\()|\bset\s+role\b|pgsodium|vault\./i],
  ['인증·비밀값', /service_role|SERVICE_ROLE|\bauth\.admin\b|\.auth\.admin\b|verify_jwt|jsonwebtoken|\bjwt\.(?:sign|verify)\b|\bAuthorization\b\s*[:=]|\bBearer\s+\$|process\.env\.[A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD)\b|os\.environ(?:\.get)?\W+["'][A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD)\b|secrets\.[A-Z_]+|-----BEGIN [A-Z ]*PRIVATE KEY|timingSafeEqual|createHmac|signInWith|resetPasswordForEmail/],
  ['명령 실행·위험 API', /\bchild_process\b|(?<![\w.])exec(?:Sync|File|FileSync)?\s*\(|\.exec(?:Sync|File|FileSync)\s*\(|\.exec\s*\(\s*['\"`]|\bspawn(?:Sync)?\s*\(|(?<![\w$.])eval\s*\(|new\s+Function\s*\(|dangerouslySetInnerHTML|\.innerHTML\s*=|\bos\.system\b|\bsubprocess\.|\bpickle\.loads?\b|Access-Control-Allow-Origin/],
]
// 주소 뽑기(Codex·검토관 지적: 'https://www.google.com@evil.io'는 실제 접속지가 @ 뒤, 'wss://'·'//host'도 주소): 어떤 scheme://도, 따옴표·괄호·= 뒤의 //host.도메인도 본다.
// '@'가 든 주소는 접속지를 속이는 형태라 허용 목록과 상관없이 판단 불가로 올린다(hostsOf가 tricky로 돌려줌).
// 수집기에서는 새 호스트를 편입 후보로 검사한다.
const hostsOf = (text) => {
  const hosts = [], tricky = []
  for (const m of String(text).matchAll(/(?:\b[a-z][a-z0-9+.-]*:\/\/|(?:^|["'`(=\s,])\/\/(?=[A-Za-z0-9.-]+\.[A-Za-z]{2,}))([^\s/?#"'`)<>\\]*)/gi)) {
    const auth = m[1]; if (!auth) continue
    if (auth.includes('@')) tricky.push(auth.slice(0, 60))
    hosts.push(auth.slice(auth.lastIndexOf('@') + 1).replace(/:\d*$/, '').toLowerCase())
  }
  return { hosts, tricky }
}

// 승인 워크플로는 기본 브랜치만 체크아웃한다. PR 파일·시험 문자열은 기준에 넣지 않는다.
function dynamicRequest(line) {
  // 호스트를 변수로 조합하거나 호출 지점에서 확인할 수 없는 새 요청만 올린다.
  if (/https?:\/\/[^/\s'"`]*[{$]|https?:\/\/['"`]\s*\+/.test(line)) return true
  const calls = /\b(?:fetch|axios(?:\.get)?|requests\.get|httpx\.get|urlopen|page\.goto|new\s+URL)\s*\(\s*/g
  for (const m of line.matchAll(calls)) {
    const arg = line.slice(m.index + m[0].length)
    if (/^[fF]?['"`]https?:\/\/[^/\s'"`]+(?:\/|['"`]\s*[,)])/.test(arg)) continue
    if (!m[0].startsWith('new') && /^['"`]\/[^/]/.test(arg)) continue
    return true
  }
  return false
}

function crawlerHosts(read) {
  const hosts = new Set()
  const walk = (dir) => {
    let files
    try { files = readdirSync(new URL(`../${dir}/`, import.meta.url), { withFileTypes: true }) }
    catch { return } // 기준을 못 읽은 주소는 승인 대상으로 남긴다.
    for (const file of files) {
      if (/^(?:\.|__|node_modules$|tests?[_-]?)|\.(?:test|spec)\./i.test(file.name)) continue
      const path = `${dir}/${file.name}`
      if (file.isDirectory()) walk(path)
      if (!file.isFile() || !/\.(?:[mc]?[jt]s|py)$/.test(file.name)) continue
      const code = (read(path) ?? '').split('\n').filter(line => !/^\s*(?:#|\/\/)/.test(line)).join('\n')
      for (const host of hostsOf(code).hosts) hosts.add(host)
    }
  }
  walk('scripts/crawl')
  return hosts
}
const DDL_STRUCTURE = /\b(?:create|alter|drop)\s+(?:unlogged\s+|temporary\s+|temp\s+|materialized\s+)?(?:table|schema|type|domain|index|trigger|view|sequence|policy)\b|\b(?:add|drop|rename)\s+(?:column|constraint)\b|\balter\s+column\b/i
export const SECRET_REF = /process\.env\.([A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD))\b|os\.environ(?:\.get)?\W+["']([A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD))\b|\bsecrets\.([A-Za-z0-9_]+)/g
export const secretNames = (text) => new Set([...String(text ?? '').matchAll(SECRET_REF)].map((m) => m[1] ?? m[2] ?? m[3]))
export function leeApprovedAt(reviews = [], sha, author) {
  // GitHub 플랫폼이 PR 작성자 자신의 Approve 리뷰를 허용하지 않는다(API가 거절).
  // author === OWNER 차단은 그 플랫폼 규칙 위의 이중 방어이며, Lee 계정이 작성한 PR이 승인 대상이면 승인 없음(닫힌 실패)으로 남는다 — 승인 대상을 줄여 이 경우를 거의 없앴다.
  if (!sha || !author || author === OWNER) return false  // 작성자를 모르면 자기 승인인지 알 수 없어 승인 없음(닫힌 실패)
  const decisive = reviews.filter((r) => r.user?.login === OWNER && ['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state))
    .sort((x, y) => String(x.submitted_at ?? '').localeCompare(String(y.submitted_at ?? '')))
  const last = decisive[decisive.length - 1]
  return !!last && last.state === 'APPROVED' && last.commit_id === sha
}


// ===== korea-site 쪽 판정(JOBI 부품을 8절 ①~⑤에 연결) =====
const isTest = (p) => /\.test\.[mc]?[jt]sx?$|\.pglite\.test\.mjs$|(^|\/)tests\//.test(p)
const CODE_PATH = (p) => /^(?:api|scripts|src|supabase)\//.test(p) && /\.(?:[mc]?[jt]sx?|py|sql)$/.test(p) && (!isTest(p) || /_production_check\.sql$/.test(p))
const isComment = (l) => /^\s*(#|\/\/|\*|\/\*|<!--)/.test(l) || !l.trim()
const WRITE_RE = /method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]|\.(?:insert|upsert|delete|update)\(/
const CRAWL_WRITE_RE = /\bmethod["']?\s*[:=]\s*['"` ]*(?:POST|PUT|PATCH|DELETE)\b|\.(?:insert|upsert|delete|update|post|put|patch|upload|send|rpc)\s*\(/i
const PAY_RE = /stripe|payment|checkout\.session|결제/i
const norm = (l) => l.replace(/\s+/g, ' ').trim()
const patchLines = (f, sign) => String(f.patch ?? '').split('\n').filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3))).map((l) => l.slice(1))
const SIGNAL_N = { 'DB 권한·보안 설정': 1, '인증·비밀값': 3, '명령 실행·위험 API': 5 }

/** JOBI contentRisks 중 이 저장소에 해당하는 부분(내용 신호·같은 비밀키 재참조 제외·주소 위장·DDL). 수집기 신규 호스트 포함. 결과: [{n, why}] */
function contentRisks(f, readBase) {
  const out = []; const name = f.filename
  const lines = String(f.patch).split('\n').filter((l) => /^[+-]/.test(l) && !/^(?:\+\+\+|---)/.test(l))
  const text = lines.map((l) => l.slice(1)).join('\n')
  const prior = secretNames([String(f.patch).split('\n').filter((l) => /^[- ]/.test(l) && !/^---/.test(l)).join('\n'), readBase(name) ?? ''].join('\n'))
  const scanned = text.replace(SECRET_REF, (m, ...g) => { const k = g.slice(0, 3).find(Boolean); return prior.has(k) && !/SERVICE_ROLE/i.test(k) ? '(같은 비밀키)' : m })
  for (const [label, re] of CONTENT_SIGNALS) if (re.test(label === '인증·비밀값' ? scanned : text)) out.push({ n: SIGNAL_N[label] ?? 5, why: `${name}: ${label}` })
  if (/^supabase\/migrations\//.test(name) && DDL_STRUCTURE.test(text)) out.push({ n: 2, why: `${name}: DB 구조 변경(DDL)` })
  if (/^scripts\/crawl\//.test(name)) {
    const removed = new Set(lines.filter(l => l[0] === '-').map(l => l.slice(1).trim()))
    const changed = lines.filter(l => l[0] === '+').map(l => l.slice(1).trim()).filter(l => !removed.has(l))
    if (changed.some(l => !/^(#|\/\/)/.test(l) && dynamicRequest(l))) out.push({ n: 5, why: `${name}: 새 동적 수집 주소 확인 필요` })
  }
  const added = hostsOf(lines.filter((l) => l[0] === '+').join('\n'))
  if (/^scripts\/crawl\//.test(name) && added.hosts.length) {
    const known = crawlerHosts(readBase)
    for (const host of new Set(added.hosts)) {
      if (host && !known.has(host)) out.push({ n: 5, why: `${name}: 신규 수집처 ${host} — needs-lee` })
    }
  }
  for (const t of new Set(added.tricky)) out.push({ n: 3, why: `${name}: 주소에 @ 포함(접속지 위장 가능·판단 불가) ${t}` })
  return out
}

/** 변경 파일 목록 → { pending, manual:[{n, why}] }. ctx.readBase(path)=기준(master) 파일 내용, ctx.readHead(path)=PR 쪽 파일 내용(워크플로 판정용). */
export function classify(files, ctx) {
  const manual = []; const pending = []
  const hit = (n, why) => manual.push({ n, why })
  for (const f of files) {
    const p = f.filename
    // ④ CODEOWNERS·승인 판정 장치 자신 (CLAUDE.md·AGENTS.md·docs/decisions/ 문서는 일반 변경 — 2026-12-28 승인 대상에서 뺌)
    if ([p, f.previous_filename].some(x => x === '.github/CODEOWNERS' || x === '.claude/RULES_CORE.md')) { hit(4, `${p}: CODEOWNERS 보호 파일`); continue }
    if (p === 'scripts/approval-gate.mjs' || p === '.github/workflows/approval-gate.yml') { hit(4, `${p}: 승인 판정 장치 자체`); continue }
    // 워크플로: JOBI workflowGeneralChange 판정 그대로(경계·비밀키 접근 범위·고권한 실행 명령 변경·필수 검사 정의 → 수동, 내용을 못 받으면 대기)
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)) {
      const r = workflowGeneralChange(f, { base: ctx.readBase(p), head: ctx.readHead(p) })
      if (r === 'manual') hit(3, `${p}: 워크플로 경계·비밀키 범위·고권한 실행 명령·필수 검사 정의 변경`)
      else if (r === 'unknown') pending.push(`${p}: 워크플로 변경 내용을 받지 못함`)
      continue
    }
    if (typeof f.patch !== 'string' && f.status !== 'removed' && !(f.status === 'renamed' && f.changes === 0) && !/\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(p)) { pending.push(`${p}: 변경 내용을 받지 못함`); continue }
    if (!CODE_PATH(p) || typeof f.patch !== 'string') continue
    const addCode = patchLines(f, '+').filter((l) => !isComment(l))
    for (const r of contentRisks(f, ctx.readBase)) hit(r.n, r.why)
    // ⑤ 새 쓰기: 서버 함수·운영 도구가 운영 DB·외부에 쓰는 줄 — 기준 파일·지운 줄에 같은 줄이 이미 있으면 기존 쓰기, 없으면 새 쓰기(확대)
    if (/^(api|scripts\/ops|scripts\/crawl)\//.test(p)) {
      const base = ctx.readBase(p); const existing = new Set([...(base ?? '').split('\n'), ...patchLines(f, '-')].map(norm))
      // 수집기는 같은 전송을 한 번 더 넣어도 확대다. 이동한 줄만 1:1로 상쇄한다.
      const removed = patchLines(f, '-').map(norm)
      const fresh = addCode.filter((l) => {
        if (!p.startsWith('scripts/crawl/')) return WRITE_RE.test(l) && !existing.has(norm(l))
        if (!CRAWL_WRITE_RE.test(l)) return false
        const at = removed.indexOf(norm(l))
        if (at < 0) return true
        removed.splice(at, 1)
        return false
      })
      if (fresh.length) hit(5, `${p}: 기존에 없던 쓰기 호출(${base == null ? '새 파일' : '새 줄'}) — ${norm(fresh[0]).slice(0, 80)}`)
      else if (addCode.some((l) => PAY_RE.test(l)) && !(base != null && PAY_RE.test(base))) hit(5, `${p}: 결제 관련 새 코드`)
    }
  }
  return { manual, pending }
}

/** 핵심 금지 패턴(추가된 줄만): 이전 검토에서 지적된 비밀키 취급 결함의 재유입을 막는다. 파일 이름 대조가 아니라 실제 코드 내용 검사다.
 *  ① 환경변수 전체 복호화 조회 ② 키·토큰을 GITHUB_ENV로 모든 이후 단계에 전달 ③ 기존 Vercel 변수 삭제. 걸리면 승인 요청·병합을 막는다. */
export const FORBIDDEN_PATTERNS = [
  { re: /\/env\?[^"'\s]*decrypt=true/, why: '환경변수 전체 복호화 조회(decrypt=true) — 필요한 변수 한 건만 id로 조회' },
  { re: /(key|token|secret)[^\n]*>>\s*"?\$\{?GITHUB_ENV|>>\s*"?\$\{?GITHUB_ENV[^\n]*(key|token|secret)/i, why: '키·토큰을 GITHUB_ENV로 전달(이후 모든 단계에 노출) — 단계 출력으로 필요한 단계에만' },
  { re: /vercel(@\S+)?\s+env\s+(rm|remove)\b/, why: '기존 Vercel 변수 삭제 — 갱신은 env update' },
]
export function forbiddenFindings(files = []) {
  const out = []
  for (const f of files) {
    if (/\.test\.[mc]?[jt]sx?$/.test(f.filename)) continue  // 시험 파일의 예시 문자열은 대상 아님(실제 코드·워크플로만)
    for (const line of String(f.patch ?? '').split('\n')) {
      if (!line.startsWith('+') || line.startsWith('+++') || /^\+\s*(#|\/\/)/.test(line)) continue
      for (const p of FORBIDDEN_PATTERNS) if (p.re.test(line)) out.push(`${f.filename}: ${p.why}`)
    }
  }
  return [...new Set(out)]
}
/** 같은 커밋에 승인 요청을 한 번만: 같은 내용(커밋 포함)이면 건너뜀, 다른 커밋이면 기존 댓글을 고침(새 알림 없음), 경합으로 생긴 중복 댓글은 지움. */
/** approval-gate 상태를 다시 올릴지. 같은 커밋에 가장 최근 approval-gate 상태가 같은 state·설명이면 올리지 않는다
 * (판정은 매번 하되, 결과가 그대로면 상태 알림을 반복하지 않음). statuses = GET /commits/{sha}/statuses(최신 먼저). */
export function statusNeedsPost(statuses, state, description) {
  const last = (Array.isArray(statuses) ? statuses : []).find((s) => s.context === 'approval-gate')
  return !last || last.state !== state || last.description !== description
}

export function approvalCommentAction(comments, body, marker = '<!-- approval-gate -->') {
  const mine = comments.filter((c) => c.body?.startsWith(marker))
  if (!mine.length) return { op: 'create', remove: [] }
  const [first, ...dups] = mine
  return { op: first.body === body ? 'skip' : 'update', id: first.id, remove: dups.map((d) => d.id) }
}

// ───── 독립 검증(개발과 분리): 개발 세션이 아닌 별도 검증관의 결과만 인정한다 ─────
export const REVIEW_MARKER = '<!-- claude-fallback-review -->'   // JOBI claude-auto.yml 검토관과 같은 표시
export const REVIEW_BOT = 'claude[bot]'                          // Claude GitHub App만(개발 세션·PR 작성 봇의 댓글은 인정하지 않음)
export const CODEX_BOT = 'chatgpt-codex-connector[bot]'          // Codex는 Lee 계정의 `@codex review`에만 응답 — 응답이 있으면 거부권으로만 쓴다(통과 대체 아님: 요구사항 충족 판정이 없음)
/** 독립 검증 결과 판정: 현재 PR 최신 커밋(headSha)과 같은 커밋의 결과만 유효하다. 코드가 바뀌어 커밋이 달라지면 이전 결과는 stale(무효)이다.
 *  pass = 지적 0건 + 최초 요구사항 충족 / fail = 지적 있음·요구사항 미충족·Codex 지적 / stale = 이전 커밋 결과만 있음 / missing = 결과 없음. */
export function independentReview({ comments = [], codexReviews = [], codexComments = [], headSha }) {
  const recs = comments.filter((c) => c.user?.login === REVIEW_BOT && String(c.body ?? '').startsWith(REVIEW_MARKER)).map((c) => {
    const l = String(c.body).split('\n').map((x) => x.trim())
    return { sha: (l[1] ?? '').replace(/^sha:\s*/, ''), findings: Number((l[2] ?? '').match(/^findings:\s*(\d+)$/)?.[1] ?? NaN), req: (l[3] ?? '').match(/^requirements:\s*(met|unmet|unknown)$/)?.[1] ?? null, body: String(c.body) }
  })
  const codexVeto = codexComments.some((c) => c.user?.login === CODEX_BOT && c.commit_id === headSha && /\bP[12]\b/.test(String(c.body ?? ''))) || codexReviews.some((r) => r.user?.login === CODEX_BOT && r.commit_id === headSha && r.state === 'CHANGES_REQUESTED')
  const mine = recs.filter((r) => r.sha === headSha).pop()
  if (codexVeto) return { status: 'fail', why: 'Codex 지적(P1·P2)이 현재 커밋에 있음' }
  if (!mine) return recs.length ? { status: 'stale', why: '코드가 바뀌어 이전 커밋의 독립 검증 결과가 무효 — 현재 커밋 재검증 필요' } : { status: 'missing', why: '독립 검증 결과 없음' }
  if (!Number.isFinite(mine.findings) || !mine.req) return { status: 'fail', why: '독립 검증 결과 형식 오류' }
  if (mine.req === 'unmet') return { status: 'fail', why: '최초 요구사항 미충족(독립 검증 판정)' }
  if (mine.req === 'unknown') return { status: 'fail', why: '독립 검증관이 최초 요구사항을 확인하지 못함 — 통과 아님' }
  if (mine.findings > 0) return { status: 'fail', why: `독립 검증 지적 ${mine.findings}건` }
  return { status: 'pass', why: '독립 검증 통과(지적 0건·요구사항 충족)' }
}
/** 독립 검증 실행 요청 계획(커밋당): 결과가 없을 때만. 요청마다 표시 댓글 `<!-- review-requested:커밋:n -->`을 남겨 같은 커밋을 반복 요청하지 않고,
 *  요청한 검증 실행이 끝났는데 결과가 없으면(실패) 한 번만 다시 요청하며, 2번 실패하면 이 PR만 보류(blocked)한다. runs = 이름 `독립 검증 PR #N`의 실행들. */
export function reviewRequestPlan({ comments = [], runs = [], sha }) {
  const marks = comments.filter((c) => String(c.body ?? '').startsWith(`<!-- review-requested:${sha}:`))
  if (!marks.length) return { action: 'request', attempt: 1 }
  const last = marks[marks.length - 1]
  const since = runs.filter((r) => String(r.created_at ?? '') >= String(last.created_at ?? ''))
  const finished = since.filter((r) => r.status === 'completed')
  if (!finished.length) return { action: 'wait', attempt: marks.length }
  return marks.length < 2 ? { action: 'request', attempt: marks.length + 1 } : { action: 'blocked', attempt: marks.length, cause: finished.at(-1).conclusion ?? 'unknown' }
}
/** 검증 실행이 판정에 쓸 만큼 끝났는지. 검증 실행은 마지막 잡(review-gate)이 게이트를 부르므로, 게이트가 볼 때 실행 전체는 아직 진행 중이다 —
 *  검증(review)·게시(review-publish) 잡이 둘 다 끝났으면 끝난 실행으로 센다(결과 댓글이 없으면 '결과 없이 끝남' → 재요청·보류 판정). jobs = 그 실행의 잡 목록. */
export const REVIEW_JOBS = ['review', 'review-publish']
export function settleReviewRun(run, jobs = []) {
  if (run.status === 'completed') return run
  const mine = REVIEW_JOBS.map((n) => jobs.find((j) => j.name === n))
  if (mine.some((j) => !j || j.status !== 'completed')) return run
  return { ...run, status: 'completed', conclusion: mine.map((j) => j.conclusion ?? 'unknown').join('/') }
}
/** 작업 그룹 체크리스트에 독립 검증 지적 수정 항목을 둔다: 지적이 있으면 추가(같은 PR·커밋은 한 번만, 앞 커밋의 미완료 수정 항목은 새 커밋으로 대체 표시),
 *  이미 수정 시도가 2번 있었는데 또 실패하면 새 항목을 `(대기: 외부 · 반복 실패 보류)`로 두어 큐가 더 집지 않고(이 PR만 보류, 다른 항목은 계속), 통과하면 완료 표시. */
export function syncFixItem(body, pr, sha7, status) {
  const b = String(body ?? ''); const label = `PR #${pr} 독립 검증 지적 수정`
  if (status === 'fail') {
    if (b.includes(`${label}(${sha7})`)) return b
    const prior = b.split('\n').filter((l) => /^\s*[-*]\s+\[.\]/.test(l) && l.includes(`${label}(`)).length
    const lines = b.split('\n').map((l) => (l.includes(`${label}(`) && /\[ \]/.test(l) && !/대기:/.test(l) ? l.replace('[ ]', '[x]') + ' — 새 커밋으로 대체(자동 기록)' : l))
    const held = prior >= 2 ? ' (대기: 외부 · 반복 실패 보류: 독립 검증)' : ''
    return `${lines.join('\n').replace(/\n*$/, '\n')}- [ ] ${label}(${sha7}) — 검증 댓글의 지적·미충족 요구사항을 고쳐 같은 PR에 반영${held}\n`
  }
  if (status === 'pass') return b.split('\n').map((l) => (l.includes(label) && /\[ \]/.test(l) ? l.replace('[ ]', '[x]') + ' — 재검증 통과(자동 기록)' : l)).join('\n')
  return b
}

/** 작업 큐 기록(게시 코드가 PR에 직접 쓴 고정 형식 댓글)에서 이 PR의 큐 작업을 읽는다. 큐 봇이 쓴 댓글이고, 기록의 브랜치가 이 PR 브랜치와 같을 때만 인정한다.
 *  PR 본문·다른 사람 댓글·라벨은 근거가 아니다(AI·외부인이 쓸 수 있는 글로 자동 진행 권한을 주지 않는다). */
export const QUEUE_AUTHOR = 'claude[bot]'
export function queueTask(comments = [], headRef = '') {
  for (const c of [...comments].reverse()) {
    if (c.user?.login !== QUEUE_AUTHOR) continue
    const l = String(c.body ?? '').replace(/\r\n/g, '\n').split('\n')
    if (l[0] !== '<!-- queue-task -->') continue
    const m = [l[1]?.match(/^issue: (\d+)$/), l[2]?.match(/^item: ([0-9a-f]{8}|-)$/), l[3]?.match(/^normal: (true|false)$/), l[4]?.match(/^branch: (\S+)$/)]
    if (m.some((x) => !x) || m[3][1] !== headRef) return null
    return { issue: Number(m[0][1]), item: m[1][1] === '-' ? '' : m[1][1], normal: m[2][1] === 'true' }
  }
  return null
}
const READIED = '<!-- approval-gate-readied -->'

/** 판정. checks = 이름 → 결론. 승인 요청(askLee)은 필수 검사가 모두 통과한 뒤에만. */
export function decide({ files, labels = [], draft = false, approvedAtHead = false, checks = {}, required = ['checks', 'deploy'], ctx, review = { status: 'missing', why: '독립 검증 결과 없음' }, conflict = false, queueHold = '' }) {
  const { manual, pending } = classify(files, ctx)
  if (labels.includes('needs-lee')) manual.push({ n: 0, why: '`needs-lee` 라벨(Lee 결정 대기)' })
  // 큐가 일반 작업으로 기록한 PR은 병합 직전에도 큐 작업의 현재 상태를 다시 본다 — 그 사이 대표 결정 대기가 됐으면 자동 병합하지 않고 승인 대상으로 둔다.
  if (queueHold) manual.push({ n: 0, why: `작업 큐 작업이 대표 결정 대기로 바뀜: ${queueHold}` })
  const needsLee = manual.length > 0
  const failed = required.filter((r) => checks[r] && checks[r] !== 'success' && checks[r] !== 'pending')
  const waiting = required.filter((r) => !checks[r] || checks[r] === 'pending')
  const checksGreen = !failed.length && !waiting.length
  // 핵심 금지 패턴이 추가된 PR은 승인 요청·병합을 모두 막는다(필수 검사 통과와 별도 판정).
  const forbidden = forbiddenFindings(files)
  // 승인 대상 PR은 독립 검증 통과가 있어야만 승인 요청·병합한다(필수 검사 통과와 별도 판정, 현재 커밋 기준).
  const reviewOk = !needsLee || review.status === 'pass'
  // 승인 시점: master와 충돌한 PR은 승인해도 병합할 수 없고, 충돌을 풀면 커밋이 바뀌어 다시 승인해야 한다 — 충돌이 풀린 뒤에만 독립 검증·승인 요청을 한다.
  const askLee = needsLee && !approvedAtHead && checksGreen && !pending.length && !forbidden.length && reviewOk && !conflict
  let state; let text
  if (forbidden.length) { state = 'failure'; text = `금지 패턴 — 승인 요청 차단: ${forbidden[0]}` }
  else if (pending.length) { state = 'pending'; text = `판정 대기(승인 요청 아님): ${pending[0]}` }
  else if (conflict) { state = 'failure'; text = `master와 충돌 — ${needsLee ? '승인 요청' : '병합'} 전에 충돌을 풀어야 함(풀린 커밋으로 다시 판정)` }
  else if (failed.length) { state = 'failure'; text = `필수 검사 실패: ${failed.join(', ')} — 승인 요청 전에 고침` }
  else if (waiting.length) { state = 'pending'; text = `필수 검사 대기(통과 뒤 ${needsLee ? 'Lee Approve 요청' : '자동 병합'}): ${waiting.join(', ')}` }
  else if (needsLee && review.status === 'fail') { state = 'failure'; text = `독립 검증 실패 — 승인 요청 차단·수정 후 재검증: ${review.why}` }
  else if (needsLee && review.status === 'blocked') { state = 'failure'; text = `독립 검증 2회 실행 실패 — 이 PR만 보류(원인 확인 필요): ${review.why}` }
  else if (needsLee && review.status !== 'pass') { state = 'pending'; text = `독립 검증 대기(승인 요청 전 필수): ${review.why}` }
  else if (needsLee && !approvedAtHead) { state = 'pending'; text = `Lee Approve 필요(${[...new Set(manual.map((m) => m.n))].join('·')}): ${manual[0].why}` }
  else { state = 'success'; text = needsLee ? 'Lee Approve 확인됨' : '승인 불필요(일반 변경) — 필수 검사 통과, 자동 병합' }
  const mergeable = state === 'success' && !draft
  return { needsLee, askLee, manual, pending, state, text, mergeable, failed, waiting, forbidden, review, conflict }
}

// ---- 실행(워크플로) ----
const baseCtx = (repo, headSha) => ({
  readBase: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null),
  readHead: (p) => headFiles.get(p) ?? null,
})
const headFiles = new Map()
const API = process.env.GH_API || 'https://api.github.com'
async function gh(path, init = {}) {
  const r = await fetch(`${API}${path}`, { ...init, headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', ...(init.headers ?? {}) } })
  if (!r.ok && !init.okStatus?.includes(r.status)) throw new Error(`${init.method ?? 'GET'} ${path} -> ${r.status}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}
const all = async (path) => { const out = []; for (let i = 1; i < 11; i++) { const page = await gh(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${i}`); out.push(...page); if (page.length < 100) break } return out }

async function evaluate(repo, number) {
  const pr = await gh(`/repos/${repo}/pulls/${number}`)
  if (pr.state !== 'open') return null
  const files = await all(`/repos/${repo}/pulls/${number}/files`)
  headFiles.clear()
  for (const f of files) if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(f.filename) && f.status === 'modified') {
    const c = await gh(`/repos/${repo}/contents/${f.filename}?ref=${pr.head.sha}`, { okStatus: [404] })
    if (c?.content) headFiles.set(f.filename, Buffer.from(c.content, 'base64').toString('utf8'))
  }
  const reviews = await all(`/repos/${repo}/pulls/${number}/reviews`)
  const approvedAtHead = leeApprovedAt(reviews, pr.head.sha, pr.user.login)
  const runs = (await gh(`/repos/${repo}/commits/${pr.head.sha}/check-runs?per_page=100`)).check_runs
  const checks = {}; for (const r of runs) checks[r.name] = r.status === 'completed' ? r.conclusion : 'pending'
  // 독립 검증(현재 커밋 기준): 개발 세션이 아닌 검증관(claude[bot])의 결과 댓글 + Codex 지적(있으면)
  const comments = await all(`/repos/${repo}/issues/${number}/comments`)
  const codexComments = await all(`/repos/${repo}/pulls/${number}/comments`).catch(() => [])
  let review = independentReview({ comments, codexReviews: reviews, codexComments, headSha: pr.head.sha })
  let plan = { action: 'none' }
  if (review.status === 'missing' || review.status === 'stale') {
    const wr = await gh(`/repos/${repo}/actions/workflows/claude-task.yml/runs?event=workflow_dispatch&per_page=30`, { okStatus: [404] }).catch(() => null)
    const runs = []
    for (const r of (wr?.workflow_runs ?? []).filter((x) => x.display_title === `독립 검증 PR #${number}`)) {
      const jobs = r.status === 'completed' ? [] : (await gh(`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`, { okStatus: [404] }).catch(() => null))?.jobs ?? []
      runs.push(settleReviewRun(r, jobs))
    }
    plan = reviewRequestPlan({ comments, runs, sha: pr.head.sha })
    if (plan.action === 'blocked') review = { status: 'blocked', why: `검증 실행이 2번 실패(원인: ${plan.cause})` }
  }
  // 작업 큐 PR: 큐 기록(이슈·항목)을 읽고 그 작업의 현재 상태를 판정 때마다 새로 조회한다(Ready 전환 직전·병합 직전 모두 이 값을 쓴다). 조회 실패는 보류.
  const task = pr.user.login === QUEUE_AUTHOR ? queueTask(comments, pr.head.ref) : null
  let hold = ''
  if (task) hold = (task.normal ? null : '큐가 집을 때 일반 작업으로 판정하지 않음') ?? taskHold(await gh(`/repos/${repo}/issues/${task.issue}`).catch(() => null), task.item) ?? ''
  const d = decide({ files, labels: pr.labels.map((l) => l.name), draft: pr.draft, approvedAtHead, checks, ctx: baseCtx(repo, pr.head.sha), review, conflict: pr.mergeable === false, queueHold: task?.normal ? hold : '' })
  return { pr, d, comments, plan, files, task, hold }
}

/** 병합 뒤 직접 불러야 하는 워크플로. GITHUB_TOKEN 병합은 push 트리거를 깨우지 않는다 — 배포는 항상,
 * DB 적용(migrations-apply)은 그 워크플로의 push 경로(paths)와 같은 파일이 바뀐 PR일 때만 부른다(경로 목록은 시험이 워크플로와 대조). */
export const MIGRATION_PATHS = [/^supabase\/migrations\//, /^supabase\/tests\/[^/]*_production_check\.sql$/, /^scripts\/ops\/apply-migrations\.mjs$/, /^scripts\/ops\/live-check\.mjs$/]
export function postMergeWorkflows(files = []) {
  const db = files.some((f) => MIGRATION_PATHS.some((re) => re.test(f.filename) || (f.previous_filename && re.test(f.previous_filename))))
  return ['vercel-deploy.yml', ...(db ? ['migrations-apply.yml'] : [])]
}
const wfLabel = (wf) => wf.replace(/\.ya?ml$/, '')

export async function runPr(repo, number, again = false) {
  const e = await evaluate(repo, number); if (!e) return
  const { pr, d, comments: cmts, plan, files, task, hold } = e
  const sha7 = pr.head.sha.slice(0, 7)
  // 일반 작업 자동 완료: 작업 큐 코드가 일반 작업으로 기록한 초안만, 필수 검사가 모두 통과하고 지금도 보류 사유가 없을 때 Ready로 바꾼다. 기록이 없는 초안(사람·개발 세션의 초안, 예전 큐 초안)은 그대로 둔다.
  // 바꾼 뒤에는 처음부터 다시 판정한다(승인 대상이면 독립 검증·승인 요청, 일반 변경이면 현재 상태를 다시 확인한 뒤 병합).
  // 한 PR에 한 번만: 게이트가 이미 Ready로 바꾼 적이 있는데 다시 초안이면 사람이 되돌린 것이다 — 다시 바꾸지 않는다(사람의 보류를 덮어쓰지 않음).
  const readiedBefore = cmts.some((c) => c.user?.login === 'github-actions[bot]' && String(c.body ?? '').startsWith(READIED))
  if (pr.draft && task && !again && !readiedBefore && !pr.labels.some((l) => l.name === 'needs-lee') && !d.failed.length && !d.waiting.length && !d.forbidden.length && !d.pending.length && !d.conflict) {
    if (hold) console.log(`PR #${number}: 초안 유지 — ${hold}`)
    else {
      const r = await gh('/graphql', { method: 'POST', body: JSON.stringify({ query: 'mutation($id:ID!){markPullRequestReadyForReview(input:{pullRequestId:$id}){pullRequest{isDraft}}}', variables: { id: pr.node_id } }) }).catch((err) => ({ errors: [{ message: err.message }] }))
      if (r?.data?.markPullRequestReadyForReview?.pullRequest?.isDraft === false) {
        console.log(`PR #${number}: 초안 → Ready(작업 큐가 일반 작업으로 기록 · 필수 검사 통과 · 현재 보류 없음)`)
        await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body: `${READIED}\n작업 큐 초안을 Ready로 바꿨습니다(커밋 ${sha7}, 이슈 #${task.issue} — 큐가 일반 작업으로 기록 · 필수 검사 통과 · 대표 결정 대기 없음). 이후 판정은 일반 PR과 같고, 병합 직전에 보류 상태를 다시 확인합니다.` }) })
        return runPr(repo, number, true)
      }
      console.log(`PR #${number}: Ready 전환 실패 — ${r?.errors?.[0]?.message ?? '알 수 없음'}(다음 판정에서 다시)`)
    }
  }
  // 승인 요청 전에 독립 검증을 시작한다(필수 검사가 모두 통과하고 금지 패턴·판정 대기가 없을 때, 커밋당 한 번 — 결과가 없을 때만).
  // 초안 PR은 아직 고치는 중이라 검증하지 않는다(커밋마다 검증 비용이 나가고, 끝난 커밋에 다시 검증·승인하게 됨) — Ready가 된 커밋만.
  if (d.needsLee && !d.failed.length && !d.waiting.length && !d.forbidden.length && !d.pending.length && !d.conflict && !pr.draft && plan.action === 'request') {
    const mk = await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body: `<!-- review-requested:${pr.head.sha}:${plan.attempt} -->\n독립 검증 요청(커밋 ${sha7}, ${plan.attempt}번째) — 개발 세션과 다른 검증관이 최초 요구사항과 실제 코드를 대조합니다. 통과해야 승인 요청이 나갑니다.` }) })
    try { await gh(`/repos/${repo}/actions/workflows/claude-task.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'master', inputs: { review_pr: String(number) } }) }) }
    catch (err) { await gh(`/repos/${repo}/issues/comments/${mk.id}`, { method: 'DELETE', okStatus: [404] }); console.log(`PR #${number}: 독립 검증 시작 실패 — ${err.message}(다음 판정에서 다시)`) }
  }
  // 작업 그룹 연결: 독립 검증 지적이 있으면 같은 그룹 체크리스트에 수정 항목을 두고(큐가 이어받음), 재검증 통과하면 완료 표시.
  if (d.needsLee && (d.review.status === 'fail' || d.review.status === 'pass')) {
    for (const n of linkedIssues(pr.body)) {
      const g = await gh(`/repos/${repo}/issues/${n}`, { okStatus: [404] }).catch(() => null)
      if (!g || g.pull_request || !(g.labels ?? []).some((l) => l.name === 'work-group')) continue
      const nb = syncFixItem(g.body, number, sha7, d.review.status)
      if (nb !== g.body) {
        await gh(`/repos/${repo}/issues/${n}`, { method: 'PATCH', body: JSON.stringify({ body: nb }) })
        if (d.review.status === 'fail' && !(g.labels ?? []).some((l) => l.name === 'ai-task')) await gh(`/repos/${repo}/issues/${n}/labels`, { method: 'POST', body: JSON.stringify({ labels: ['ai-task'] }) })
      }
    }
  }
  const desc = d.text.slice(0, 140)
  const prev = await gh(`/repos/${repo}/commits/${pr.head.sha}/statuses?per_page=100`).catch(() => null)
  if (statusNeedsPost(prev, d.state, desc)) await gh(`/repos/${repo}/statuses/${pr.head.sha}`, { method: 'POST', body: JSON.stringify({ state: d.state, context: 'approval-gate', description: desc }) })
  // 승인 요청 댓글은 필수 검사가 모두 통과한 뒤에만(JOBI와 같은 순서). 그 전에는 요청하지 않는다.
  const marker = '<!-- approval-gate -->'
  let body = null
  if (d.askLee) body = `${marker}\n**Lee Approve 필요** (현재 커밋 ${pr.head.sha.slice(0, 7)}, 필수 검사 통과 + ${d.review.why})\n${d.manual.map((m) => `- ${m.n ? `${'①②③④⑤'[m.n - 1]} ` : ''}${m.why}`).join('\n')}\n\n승인 1회로 이어지는 것(추가 승인 없음): 병합 → ${postMergeWorkflows(files).map(wfLabel).join(' · ')} 자동 시작 → 작업 그룹의 다음 항목 재개.\n\n_자동 판정(scripts/approval-gate.mjs, JOBI 승인 판정 방식)._`
  else if (d.forbidden.length) body = `${marker}\n**승인 요청 차단 — 금지 패턴** (커밋 ${pr.head.sha.slice(0, 7)})\n${d.forbidden.map((m) => `- ${m}`).join('\n')}\n\n해당 줄을 고치면 다시 판정합니다.`
  else if (d.mergeable && !d.needsLee) body = `${marker}\n승인 불필요(일반 변경) — 필수 검사 통과, 자동 병합합니다.`
  if (body) {
    const act = approvalCommentAction(cmts, body, marker)
    if (act.op === 'create') await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) })
    else if (act.op === 'update') await gh(`/repos/${repo}/issues/comments/${act.id}`, { method: 'PATCH', body: JSON.stringify({ body }) })
    for (const id of act.remove) await gh(`/repos/${repo}/issues/comments/${id}`, { method: 'DELETE', okStatus: [404] })
  }
  console.log(`PR #${number}: ${d.state} needsLee=${d.needsLee} askLee=${d.askLee} mergeable=${d.mergeable} failed=[${d.failed}] waiting=[${d.waiting}] — ${d.text}`)
  if (!d.mergeable) return
  const tryMerge = () => gh(`/repos/${repo}/pulls/${number}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'merge', sha: pr.head.sha }), okStatus: [405, 409] })
  let m = await tryMerge()
  // 승인·검사가 끝난 PR의 병합 거절은 대개 잠깐(기준 브랜치가 막 바뀜·GitHub 계산 중)이다 — 같은 실행에서 한 번만 다시 해 본다(커밋은 그대로라 승인도 그대로).
  if (!m?.merged) { await new Promise((r) => setTimeout(r, Number(process.env.GATE_MERGE_RETRY_MS ?? 8000))); m = await tryMerge() }
  if (m?.merged) {
    console.log(`PR #${number}: 병합됨 ${m.sha.slice(0, 7)}`)
    // GITHUB_TOKEN 병합은 push 트리거(배포·DB 적용)를 깨우지 않으므로 직접 부른다(workflow_dispatch는 허용됨). 하나가 실패해도 나머지는 부르고 사유를 남긴다.
    const started = []
    for (const wf of postMergeWorkflows(files)) {
      try { await gh(`/repos/${repo}/actions/workflows/${wf}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'master' }) }); started.push(wfLabel(wf)) }
      catch (err) { console.log(`::error::PR #${number}: 병합 뒤 ${wf} 시작 실패 — ${err.message}(수동 실행 필요)`); started.push(`${wfLabel(wf)} — 시작 실패(수동 실행 필요)`) }
    }
    // 병합 뒤 무엇이 자동으로 이어졌는지 PR에 한 번 남긴다(승인자가 따로 실행·확인을 지시하지 않아도 되게).
    await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body: `<!-- approval-gate-merged -->\n병합됨(${m.sha.slice(0, 7)}) — 자동 시작: ${started.join(' · ')}` }) }).catch((err) => console.log(`PR #${number}: 병합 뒤 기록 실패 — ${err.message}`))
    // 작업 그룹(JOBI와 같은 방식): 병합은 그룹 완료가 아니다 — 승인·병합 기록을 남기고 풀린 다음 항목을 실행 가능으로 둔다. 실패해도 병합 결과는 그대로.
    const wg = spawnSync(process.execPath, [new URL('./work-group.mjs', import.meta.url).pathname, 'after-merge', '--repo', repo, '--pr', String(number)], { encoding: 'utf8', env: { ...process.env, GH_TOKEN: process.env.GITHUB_TOKEN } })
    console.log(String(wg.stdout || '').trim() || String(wg.stderr || '').trim())
  } else {
    // 승인·검사가 끝났는데 병합만 못 한 경우: 다시 승인할 일이 아니다 — 상태에 사유를 남긴다(다음 판정 때 같은 승인으로 다시 병합을 시도).
    console.log(`PR #${number}: 병합 보류 — ${m?.message ?? '알 수 없음'}`)
    await gh(`/repos/${repo}/statuses/${pr.head.sha}`, { method: 'POST', body: JSON.stringify({ state: 'pending', context: 'approval-gate', description: `병합 보류(다시 승인 불필요 — 다음 판정에서 재시도): ${m?.message ?? '알 수 없음'}`.slice(0, 140) }) }).catch(() => {})
  }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const repo = process.env.GITHUB_REPOSITORY; const arg = process.argv[2]
  const nums = arg && arg !== 'all' ? [Number(arg)] : (await all(`/repos/${repo}/pulls?state=open`)).map((p) => p.number)
  for (const n of nums) await runPr(repo, n).catch((err) => console.log(`PR #${n}: 오류 ${err.message}(다음 실행에서 다시)`))
}
