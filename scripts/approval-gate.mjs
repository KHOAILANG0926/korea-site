// 승인 자동 판정·자동 병합(CLAUDE.md 8절 ①~⑤). JOBI `scripts/decision-approval-gate.mjs`(2026-12-10 기준)의 판정 함수를 **그대로 가져와** 쓴다 —
// 워크플로 판정(workflowGeneralChange·secretScope·withoutSimpleSecretRefs …)·내용 신호(CONTENT_SIGNALS)·새 외부 주소·Lee 승인 판정(leeApprovedAt)은 JOBI 코드 그대로이고,
// 저장소가 달라 import할 수 없어 복사했다(JOBI 쪽 변경 없음). JOBI 판정이 바뀌면 이 복사본을 같은 PR에서 맞춘다. JOBI 전용 부분(앱 화면·공고 정책 데이터·ops SQL·의존성·덧대기 등록부·GitHub App 토큰)은 가져오지 않았다.
// 판정: 하나라도 해당하면 Lee의 현재 커밋 Approve가 있어야 병합하고, 해당이 없으면 필수 검사(checks·deploy) 통과 뒤 자동 병합한다.
// 승인 요청은 필수 검사가 모두 통과한 뒤에만 한다. 변경 내용을 못 받은 것은 위험이 아니라 대기다(승인 요청 아님). 새 승인 시스템은 없다(기존 GitHub Approve·ci·deploy).
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'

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


// ===== JOBI 복사(내용 신호·새 외부 주소·비밀키 참조·Lee 승인) =====
export const CONTENT_SIGNALS = [
  ['DB 권한·보안 설정', /\b(?:create|alter|drop)\s+(?:or\s+replace\s+)?(?:policy|role|user|extension)\b|row\s+level\s+security|\b(?:grant|revoke)\s+\w|security\s+definer|\bauth\.(?:users|uid\(|jwt\(|role\()|\bset\s+role\b|pgsodium|vault\./i],
  ['인증·비밀값', /service_role|SERVICE_ROLE|\bauth\.admin\b|\.auth\.admin\b|verify_jwt|jsonwebtoken|\bjwt\.(?:sign|verify)\b|\bAuthorization\b\s*[:=]|\bBearer\s+\$|process\.env\.[A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD)\b|os\.environ(?:\.get)?\W+["'][A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD)\b|secrets\.[A-Z_]+|-----BEGIN [A-Z ]*PRIVATE KEY|timingSafeEqual|createHmac|signInWith|resetPasswordForEmail/],
  ['명령 실행·위험 API', /\bchild_process\b|(?<![\w.])exec(?:Sync|File|FileSync)?\s*\(|\.exec(?:Sync|File|FileSync)\s*\(|\.exec\s*\(\s*['\"`]|\bspawn(?:Sync)?\s*\(|(?<![\w$.])eval\s*\(|new\s+Function\s*\(|dangerouslySetInnerHTML|\.innerHTML\s*=|\bos\.system\b|\bsubprocess\.|\bpickle\.loads?\b|Access-Control-Allow-Origin/],
]
const KNOWN_HOST_SET = new Set(['wuorkrreiryqrfhajgwz.supabase.co', 'places.googleapis.com', 'maps.googleapis.com', 'api.vercel.com', 'api.github.com', 'github.com', 'registry.npmjs.org',
  'www.openstreetmap.org', 'tile.openstreetmap.org', 'nominatim.openstreetmap.org', 'zalo.me', 'oauth.zaloapp.com', 'korea-site-psi.vercel.app', 'www.w3.org', 'schema.org', 'localhost', '127.0.0.1'])
const KNOWN_HOSTS = { test: (h) => KNOWN_HOST_SET.has(h) || /(?:^|\.)example\.(?:com|org|net)$|\.(?:invalid|test|example)$/.test(h) }
// 주소 뽑기(Codex·검토관 지적: 'https://www.google.com@evil.io'는 실제 접속지가 @ 뒤, 'wss://'·'//host'도 주소): 어떤 scheme://도, 따옴표·괄호·= 뒤의 //host.도메인도 본다.
// '@'가 든 주소는 접속지를 속이는 형태라 허용 목록과 상관없이 판단 불가로 올린다(hostsOf가 tricky로 돌려줌).
const hostsOf = (text) => {
  const hosts = [], tricky = []
  for (const m of String(text).matchAll(/(?:\b[a-z][a-z0-9+.-]*:\/\/|(?:^|["'`(=\s,])\/\/(?=[A-Za-z0-9.-]+\.[A-Za-z]{2,}))([^\s/?#"'`)<>\\]*)/gi)) {
    const auth = m[1]; if (!auth) continue
    if (auth.includes('@')) tricky.push(auth.slice(0, 60))
    hosts.push(auth.slice(auth.lastIndexOf('@') + 1).replace(/:\d*$/, '').toLowerCase())
  }
  return { hosts, tricky }
}
const DDL_STRUCTURE = /\b(?:create|alter|drop)\s+(?:unlogged\s+|temporary\s+|temp\s+|materialized\s+)?(?:table|schema|type|domain|index|trigger|view|sequence|policy)\b|\b(?:add|drop|rename)\s+(?:column|constraint)\b|\balter\s+column\b/i
export const SECRET_REF = /process\.env\.([A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD))\b|os\.environ(?:\.get)?\W+["']([A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD))\b|\bsecrets\.([A-Za-z0-9_]+)/g
export const secretNames = (text) => new Set([...String(text ?? '').matchAll(SECRET_REF)].map((m) => m[1] ?? m[2] ?? m[3]))
export function leeApprovedAt(reviews = [], sha, author) {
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
const PAY_RE = /stripe|payment|checkout\.session|결제/i
const norm = (l) => l.replace(/\s+/g, ' ').trim()
const patchLines = (f, sign) => String(f.patch ?? '').split('\n').filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3))).map((l) => l.slice(1))
const SIGNAL_N = { 'DB 권한·보안 설정': 1, '인증·비밀값': 3, '명령 실행·위험 API': 5 }

/** JOBI contentRisks 중 이 저장소에 해당하는 부분(내용 신호·같은 비밀키 재참조 제외·새 외부 주소·DDL). 결과: [{n, why}] */
function contentRisks(f, readBase) {
  const out = []; const name = f.filename
  const lines = String(f.patch).split('\n').filter((l) => /^[+-]/.test(l) && !/^(?:\+\+\+|---)/.test(l))
  const text = lines.map((l) => l.slice(1)).join('\n')
  const prior = secretNames([String(f.patch).split('\n').filter((l) => /^[- ]/.test(l) && !/^---/.test(l)).join('\n'), readBase(name) ?? ''].join('\n'))
  const scanned = text.replace(SECRET_REF, (m, ...g) => { const k = g.slice(0, 3).find(Boolean); return prior.has(k) && !/SERVICE_ROLE/i.test(k) ? '(같은 비밀키)' : m })
  for (const [label, re] of CONTENT_SIGNALS) if (re.test(label === '인증·비밀값' ? scanned : text)) out.push({ n: SIGNAL_N[label] ?? 5, why: `${name}: ${label}` })
  if (/^supabase\/migrations\//.test(name) && DDL_STRUCTURE.test(text)) out.push({ n: 2, why: `${name}: DB 구조 변경(DDL)` })
  const added = hostsOf(lines.filter((l) => l[0] === '+').join('\n')); const before = new Set(hostsOf(lines.filter((l) => l[0] === '-').join('\n')).hosts)
  for (const t of new Set(added.tricky)) out.push({ n: 3, why: `${name}: 주소에 @ 포함(접속지 위장 가능·판단 불가) ${t}` })
  for (const h of new Set(added.hosts)) if (h && !KNOWN_HOSTS.test(h) && !before.has(h)) out.push({ n: 3, why: `${name}: 새 외부 주소 ${h}` })
  return out
}

/** 변경 파일 목록 → { pending, manual:[{n, why}] }. ctx.readBase(path)=기준(master) 파일 내용, ctx.readHead(path)=PR 쪽 파일 내용(워크플로 판정용). */
export function classify(files, ctx) {
  const manual = []; const pending = []
  const hit = (n, why) => manual.push({ n, why })
  for (const f of files) {
    const p = f.filename
    // ④ 확정 정책·결정 문서·승인 판정 장치 자신
    if (/^(CLAUDE\.md|AGENTS\.md|\.github\/CODEOWNERS)$/.test(p) || p.startsWith('docs/decisions/')) { hit(4, `${p}: 확정 정책·결정 문서`); continue }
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
      const fresh = addCode.filter((l) => WRITE_RE.test(l) && !existing.has(norm(l)))
      if (fresh.length) hit(5, `${p}: 기존에 없던 쓰기 호출(${base == null ? '새 파일' : '새 줄'}) — ${norm(fresh[0]).slice(0, 80)}`)
      else if (addCode.some((l) => PAY_RE.test(l)) && !(base != null && PAY_RE.test(base))) hit(5, `${p}: 결제 관련 새 코드`)
    }
  }
  return { manual, pending }
}

/** PR 본문의 `- 변경 파일: a, b` 보고 줄 → 경로 목록(없으면 null). */
export function declaredFiles(body) {
  const m = String(body ?? '').match(/^\s*(?:[-*]\s+)?변경 파일[:：]\s*(.+)$/m)
  return m ? [...new Set(m[1].split(/[,，]/).map((x) => x.replace(/[`'"]/g, '').trim()).filter(Boolean))] : null
}
/** 보고(PR 본문)와 실제 변경 파일(GitHub 파일 목록)의 불일치. 비어 있으면 일치. 판정은 AI의 설명이 아니라 GitHub가 준 diff 파일 목록과의 대조다. */
export function reportMismatch(body, files) {
  const declared = declaredFiles(body)
  if (!declared) return ['PR 본문에 `- 변경 파일: …` 보고 줄이 없어 실제 변경과 대조할 수 없음']
  const actual = files.map((f) => f.filename)
  const out = []
  const claimedOnly = declared.filter((d) => !actual.includes(d)); if (claimedOnly.length) out.push(`보고에는 있으나 실제 변경에 없음: ${claimedOnly.slice(0, 5).join(', ')}`)
  const unreported = actual.filter((a) => !declared.includes(a)); if (unreported.length) out.push(`실제로 바뀌었으나 보고에 없음: ${unreported.slice(0, 5).join(', ')}`)
  return out
}
/** 같은 커밋에 승인 요청을 한 번만: 같은 내용(커밋 포함)이면 건너뜀, 다른 커밋이면 기존 댓글을 고침(새 알림 없음), 경합으로 생긴 중복 댓글은 지움. */
export function approvalCommentAction(comments, body, marker = '<!-- approval-gate -->') {
  const mine = comments.filter((c) => c.body?.startsWith(marker))
  if (!mine.length) return { op: 'create', remove: [] }
  const [first, ...dups] = mine
  return { op: first.body === body ? 'skip' : 'update', id: first.id, remove: dups.map((d) => d.id) }
}

/** 판정. checks = 이름 → 결론. 승인 요청(askLee)은 필수 검사가 모두 통과한 뒤에만. */
export function decide({ files, labels = [], draft = false, approvedAtHead = false, checks = {}, required = ['checks', 'deploy'], ctx, body }) {
  const { manual, pending } = classify(files, ctx)
  if (labels.includes('needs-lee')) manual.push({ n: 0, why: '`needs-lee` 라벨(Lee 결정 대기)' })
  const needsLee = manual.length > 0
  const failed = required.filter((r) => checks[r] && checks[r] !== 'success' && checks[r] !== 'pending')
  const waiting = required.filter((r) => !checks[r] || checks[r] === 'pending')
  const checksGreen = !failed.length && !waiting.length
  // 보고 대조(승인 대상 PR만): body는 실행기가 항상 넘긴다. 불일치면 승인 요청·병합을 모두 막는다.
  const mismatch = needsLee && body !== undefined ? reportMismatch(body, files) : []
  const askLee = needsLee && !approvedAtHead && checksGreen && !pending.length && !mismatch.length
  let state; let text
  if (pending.length) { state = 'pending'; text = `판정 대기(승인 요청 아님): ${pending[0]}` }
  else if (mismatch.length) { state = 'failure'; text = `보고와 실제 코드 불일치 — 승인 요청 차단: ${mismatch[0]}` }
  else if (failed.length) { state = 'failure'; text = `필수 검사 실패: ${failed.join(', ')} — 승인 요청 전에 고침` }
  else if (waiting.length) { state = 'pending'; text = `필수 검사 대기(통과 뒤 ${needsLee ? 'Lee Approve 요청' : '자동 병합'}): ${waiting.join(', ')}` }
  else if (needsLee && !approvedAtHead) { state = 'pending'; text = `Lee Approve 필요(${[...new Set(manual.map((m) => m.n))].join('·')}): ${manual[0].why}` }
  else { state = 'success'; text = needsLee ? 'Lee Approve 확인됨' : '승인 불필요(일반 변경) — 필수 검사 통과, 자동 병합' }
  const mergeable = state === 'success' && !draft
  return { needsLee, askLee, manual, pending, state, text, mergeable, failed, waiting, mismatch }
}

// ---- 실행(워크플로) ----
const baseCtx = (repo, headSha) => ({
  readBase: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null),
  readHead: (p) => headFiles.get(p) ?? null,
})
const headFiles = new Map()
const API = 'https://api.github.com'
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
  const d = decide({ files, labels: pr.labels.map((l) => l.name), draft: pr.draft, approvedAtHead, checks, ctx: baseCtx(repo, pr.head.sha), body: pr.body ?? '' })
  return { pr, d }
}

export async function runPr(repo, number) {
  const e = await evaluate(repo, number); if (!e) return
  const { pr, d } = e
  await gh(`/repos/${repo}/statuses/${pr.head.sha}`, { method: 'POST', body: JSON.stringify({ state: d.state, context: 'approval-gate', description: d.text.slice(0, 140) }) })
  // 승인 요청 댓글은 필수 검사가 모두 통과한 뒤에만(JOBI와 같은 순서). 그 전에는 요청하지 않는다.
  const marker = '<!-- approval-gate -->'
  let body = null
  if (d.askLee) body = `${marker}\n**Lee Approve 필요** (현재 커밋 ${pr.head.sha.slice(0, 7)}, 필수 검사 통과)\n${d.manual.map((m) => `- ${m.n ? `${'①②③④⑤'[m.n - 1]} ` : ''}${m.why}`).join('\n')}\n\n_자동 판정(scripts/approval-gate.mjs, JOBI 승인 판정 방식)._`
  else if (d.mismatch.length) body = `${marker}\n**승인 요청 차단 — 보고와 실제 코드 불일치** (커밋 ${pr.head.sha.slice(0, 7)})\n${d.mismatch.map((m) => `- ${m}`).join('\n')}\n\nPR 본문의 \`- 변경 파일:\` 줄을 실제 변경에 맞게 고치거나 코드를 보고에 맞게 고치면 다시 판정합니다.`
  else if (d.mergeable && !d.needsLee) body = `${marker}\n승인 불필요(일반 변경) — 필수 검사 통과, 자동 병합합니다.`
  if (body) {
    const act = approvalCommentAction(await all(`/repos/${repo}/issues/${number}/comments`), body, marker)
    if (act.op === 'create') await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) })
    else if (act.op === 'update') await gh(`/repos/${repo}/issues/comments/${act.id}`, { method: 'PATCH', body: JSON.stringify({ body }) })
    for (const id of act.remove) await gh(`/repos/${repo}/issues/comments/${id}`, { method: 'DELETE', okStatus: [404] })
  }
  console.log(`PR #${number}: ${d.state} needsLee=${d.needsLee} askLee=${d.askLee} mergeable=${d.mergeable} failed=[${d.failed}] waiting=[${d.waiting}] — ${d.text}`)
  if (!d.mergeable) return
  const m = await gh(`/repos/${repo}/pulls/${number}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'merge', sha: pr.head.sha }), okStatus: [405, 409] })
  if (m?.merged) {
    console.log(`PR #${number}: 병합됨 ${m.sha.slice(0, 7)}`)
    // GITHUB_TOKEN 병합은 push 트리거 배포를 깨우지 않으므로 배포를 직접 부른다(workflow_dispatch는 허용됨).
    await gh(`/repos/${repo}/actions/workflows/vercel-deploy.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'master' }) })
    // 작업 그룹(JOBI와 같은 방식): 병합은 그룹 완료가 아니다 — 승인·병합 기록을 남기고 풀린 다음 항목을 실행 가능으로 둔다. 실패해도 병합 결과는 그대로.
    const wg = spawnSync(process.execPath, [new URL('./work-group.mjs', import.meta.url).pathname, 'after-merge', '--repo', repo, '--pr', String(number)], { encoding: 'utf8', env: { ...process.env, GH_TOKEN: process.env.GITHUB_TOKEN } })
    console.log(String(wg.stdout || '').trim() || String(wg.stderr || '').trim())
  } else console.log(`PR #${number}: 병합 보류 — ${m?.message ?? '알 수 없음'}`)
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const repo = process.env.GITHUB_REPOSITORY; const arg = process.argv[2]
  const nums = arg && arg !== 'all' ? [Number(arg)] : (await all(`/repos/${repo}/pulls?state=open`)).map((p) => p.number)
  for (const n of nums) await runPr(repo, n).catch((err) => console.log(`PR #${n}: 오류 ${err.message}(다음 실행에서 다시)`))
}
