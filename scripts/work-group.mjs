#!/usr/bin/env node
// 작업 그룹 판정기 — JOBI scripts/ci/work-group.mjs(Lee 2026-12-04 「프로세스 통합 및 강제화」)를 korea-site로 옮긴 것(운영 검증 근거만 deploy-verify 대신 vercel-deploy 성공).
// 새 감시·예약 장치가 아니다. 기존 장치가 이 한 파일을 부른다:
//   · stop-gate  : 세션 종료 훅(.claude/hooks/stop-gate.mjs) — CLAUDE.md 「작업 종료 게이트」를 기계로 강제(B)
//   · pickable   : 작업 큐(claude-task.yml task-pickup) — 실행 가능 항목이 없는 그룹은 집지 않고, 같은 목적의 새 이슈는 기존 그룹에 통합·차단(A·C)
//   · after-merge: 봇 병합(approval-gate) — PR 병합으로 그룹을 닫지 않고, 승인·병합 기록을 남기고, 풀린 다음 항목이 있으면 큐에 되돌린다(A·C·E)
//   · complete   : 운영 검사 성공 뒤(deploy-success-pickup.sh) — 모든 항목이 끝난 그룹만 닫는다(E)
// 작업 그룹 = 라벨 `work-group` 이슈 한 개. 본문 체크리스트(`- [ ]`/`- [x]`)가 작업 상태다. 항목 표기:
//   (대기: 대표|검사|병합|예약|외부 [#번호])  막힌 항목 — 실행 가능 항목이 아니다. #번호가 있으면 그 PR이 병합(또는 이슈가 닫힘)되는 순간 자동으로 실행 가능이 된다(승인 뒤 재개).
//                                            단 `(대기: 대표 #N)`은 그 PR #N의 대표 승인만 뜻하므로 #N이 병합되면 항목이 자동으로 완료 표시된다(병합이 곧 승인 완료 — 실행 가능으로 남겨 큐가 빈 일을 시작하지 않게).
//   (대기: 운영)                             운영 검증 항목 — 운영 배포(vercel-deploy)가 master 맨 위 커밋에서 성공하면 `complete`가 같은 실행에서 자동 완료 표시하고 닫는다(사람이 성공 뒤에 따로 체크하지 않아도 되고, 재실행도 필요 없다). 그 전에는 실행 가능 항목이 아니다.
//   (범위: 경로, 경로)                       항목이 고치는 파일·폴더. 같은 범위를 고치는 열린 PR이 있으면 그 PR이 끝날 때까지 순차(대기 취급), 범위가 겹치지 않는 항목은 승인 대기 중에도 계속 실행한다.
//   (대기: 외부 · 반복 실패 보류: 원인)       같은 원인으로 큐 실행이 2번 실패한 항목 — 그 항목만 보류하고 다음 항목을 진행한다(record-failure가 표시).
//   (지속)                                   데이터 확보 같은 지속 업무 — 시스템 개발 완료 조건에 세지 않는다(E).
// 조회 실패는 위험 판정이 아니다: 종료를 막지 않고(열림 방향) 사유만 남긴다(CLAUDE.md 「승인 대상 판정」과 같은 원칙).
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const WAIT_KINDS = ['대표', '검사', '병합', '예약', '외부', '운영']
const ITEM = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/
const WAIT = new RegExp(`대기[:：]\\s*(${WAIT_KINDS.join('|')})(?:[^#\\n)]*#(\\d+))?`)
const LINK = /(?:^|\n)\s*(?:[-*]\s+)?(?:Closes|Refs|작업 그룹[:：]?)\s*#(\d+)/gi

/** 이슈 본문 체크리스트 → 항목들. HTML 주석 안의 줄은 무시. */
export function parseChecklist(body = '') {
  const items = []
  for (const line of String(body).replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const m = line.match(ITEM)
    if (!m) continue
    const text = m[2].trim()
    const w = text.match(WAIT)
    const sc = text.match(/\(범위[:：]\s*([^)]+)\)/)
    items.push({ done: m[1] !== ' ', text, ongoing: /\(지속\)/.test(text), wait: w ? { kind: w[1], ref: w[2] ? Number(w[2]) : null } : null, scope: sc ? sc[1].split(/[,，]/).map((x) => x.trim()).filter(Boolean) : [] })
  }
  return items
}

/** `PR #N 독립 검증 지적 수정(sha7)` 항목이 재검증 대기인지: 대상 PR의 지금 끝 커밋이 항목을 만든 커밋(sha7)과 다르면 수정 커밋이 이미 올라간 것이다(게이트가 새 커밋을 재검증하고 통과하면 항목을 완료 표시, 또 실패하면 새 항목으로 대체). prHeads = 열린 PR 번호 → 끝 커밋. */
export function fixAwaitingReview(text, prHeads) {
  const m = String(text).match(/PR #(\d+) 독립 검증 지적 수정\(([0-9a-f]{7})\)/)
  if (!m) return false
  const head = prHeads.get(Number(m[1]))
  return Boolean(head) && !head.startsWith(m[2])
}
/** 두 경로가 같거나 한쪽이 다른 쪽의 하위 폴더인지. */
export const pathsOverlap = (a, b) => { const x = a.replace(/\/+$/, ''), y = b.replace(/\/+$/, ''); return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`) }

/** resolved(ref) = 그 PR이 병합·이슈가 닫힘. busyPaths = 열린 PR이 지금 고치는 파일들 — 범위가 겹치는 실행 가능 항목은 순차(serial)로 미룬다. */
export function evaluate(items, { resolved = () => false, busyPaths = [], inFlight = new Set(), prHeads = null } = {}) {
  const r = { exec: [], waiting: [], done: [], ongoing: [], ops: [], serial: [] }
  for (const it of items) {
    if (it.ongoing) r.ongoing.push(it)
    else if (it.done) r.done.push(it)
    else if (it.wait?.kind === '운영') r.ops.push(it)  // 운영 검사 성공이 채우는 항목 — 막힌 것도 실행 가능한 것도 아니다(운영 검증 단계 자체)
    else if (it.wait && !(it.wait.ref && resolved(it.wait.ref))) r.waiting.push(it)
    else if (prHeads && fixAwaitingReview(it.text, prHeads)) r.serial.push(it)   // 수정 커밋이 이미 올라가 재검증을 기다리는 지적 수정 항목 — 같은 지적으로 또 시작하지 않는다
    else if (inFlight.has(itemKey(it.text))) r.serial.push(it)   // 이 항목을 이미 수행 중인 열린 PR(본문 `작업 항목: 키`)이 있음 — 같은 일을 또 시작하지 않는다
    else if (it.scope?.length && it.scope.some((sc) => busyPaths.some((bp) => pathsOverlap(sc, bp)))) r.serial.push(it)
    else r.exec.push(it)
  }
  return r
}

/** continue = 실행 가능 항목 있음 / waiting = 막힌 것만 남음 / verify-pending = 다 끝났으나 운영 검증 전 / complete = 운영 검증까지 통과. */
export function verdict(ev, { total, opsOk = false } = {}) {
  if (ev.exec.length || total === 0) return 'continue'
  if (ev.waiting.length || ev.serial?.length) return 'waiting'
  return opsOk ? 'complete' : 'verify-pending'
}

/** PR 본문이 가리키는 그룹·이슈 번호들(Closes #N / Refs #N / 작업 그룹: #N). */
export function linkedIssues(body = '') {
  return [...new Set([...String(body).matchAll(LINK)].map((m) => Number(m[1])))]
}

/** 작업 항목의 고정 키: 판정(큐가 고른 항목)·실행(PR 본문 `작업 항목: 키`)·실패(보류)·완료(병합 때 완료 표시)가 모두 같은 항목을 가리키게 한다. 대기·범위·병합 기록 같은 상태 표시는 키에 넣지 않는다. */
const keyOf = (text = '') => itemKey(text)
export const itemKey = (text = '') => createHash('sha1').update(String(text).replace(/\((?:대기|범위)[^)]*\)/g, '').replace(/\s*—\s*병합됨\(자동 기록\)/, '').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 8)
/** PR 본문의 `작업 항목: 키`. */
export const linkedItem = (body = '') => String(body).match(/(?:^|\n)\s*(?:[-*]\s+)?작업 항목[:：]?\s*([0-9a-f]{8})\b/)?.[1] ?? null
/** 키가 가리키는 미완료 항목만 완료로 표시(병합된 PR이 실제로 한 항목). */
export function tickItem(body = '', key, pr) {
  return String(body).split('\n').map((l) => { const m = l.match(ITEM); return m && m[1] === ' ' && itemKey(m[2]) === key ? l.replace('[ ]', '[x]') + ` — PR #${pr} 병합됨(자동 기록)` : l }).join('\n')
}

/** PR 자신을 가리키는 미완료 항목은 병합되면 완료로 표시한다(작업 상태 기록). 대기 표시가 없는 항목 + `(대기: 대표 #PR)`(그 PR의 대표 승인 대기 — 병합이 곧 승인 완료)만.
 *  `(대기: 병합|검사|외부|예약 #PR)`는 병합 뒤에 할 일이 남은 항목이라 표시하지 않고 실행 가능으로 풀린다(2026-12-04 #1384: 승인 대기 항목이 실행 가능으로 남아 큐가 할 일 없는 그룹을 다시 시작함). */
export function tickMergedPr(body = '', pr) {
  const re = new RegExp(`#${pr}(?!\\d)`)
  const approvalOnly = (l) => { const w = l.match(WAIT); return !w || (w[1] === '대표' && Number(w[2]) === pr) }
  return String(body).split('\n').map((l) => (ITEM.test(l) && /\[ \]/.test(l) && re.test(l) && approvalOnly(l) ? l.replace('[ ]', '[x]') + ' — 병합됨(자동 기록)' : l)).join('\n')
}

/** 운영 검증 대기 항목(`(대기: 운영)`)을 운영 검사 성공 근거와 함께 완료로 표시한다. */
export function tickOps(body = '', evidence) {
  return String(body).split('\n').map((l) => { const m = l.match(ITEM); return m && m[1] === ' ' && /대기[:：]\s*운영/.test(l) ? l.replace('[ ]', '[x]') + ` — ${evidence}(자동 기록)` : l }).join('\n')
}

/** PR 본문의 그룹 연결(작업 그룹 소속 PR이 연결 줄을 빼먹지 않게 — 필수 검사 `checks`가 부른다). 열린 작업 그룹이 있는데 연결 줄(`작업 그룹: #N`·Closes/Refs #N)도 `작업 그룹: 없음`도 없으면 문제. */
export function groupLinkProblems(body = '', openGroups = []) {
  if (!openGroups.length) return []
  if (linkedIssues(body).length || /(?:^|\n)\s*(?:[-*]\s+)?작업 그룹[:：]?\s*없음/.test(String(body))) return []
  const list = openGroups.slice(0, 6).map((g) => `#${g.number} ${String(g.title).slice(0, 40)}`).join(' / ')
  return [`작업 그룹 연결: 열린 작업 그룹(${list})이 있는데 PR 본문에 연결 줄이 없음 — 이 PR이 속한 그룹이면 \`- 작업 그룹: #N\`, 별개 작업이면 \`- 작업 그룹: 없음\` 한 줄을 본문에 적는다(소속 PR은 병합 때 그룹 기록·다음 항목 재개가 이 줄로 이어진다)`]
}

const STOP = new Set(['작업', '개선', '수정', '추가', '기능', '적용', '관련', '진행', '확인', '정리'])
export function titleTokens(title = '') {
  return new Set((String(title).toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((w) => !STOP.has(w)))
}
export function overlap(a, b) {
  const A = titleTokens(a), B = titleTokens(b)
  const shared = [...A].filter((w) => B.has(w)).length
  return { shared, ratio: shared / Math.max(1, Math.min(A.size, B.size)) }
}

/** 새 이슈를 큐가 따로 시작해도 되는지. integrate = 본문이 `작업 그룹: #G`로 지목 / block = 같은 목적으로 보이는 그룹이 있음(`작업 그룹: 없음`으로 풀 수 있음) / ok. */
export function splitDecision(issue, groups) {
  const body = String(issue.body ?? '')
  const named = body.match(/(?:^|\n)\s*(?:[-*]\s+)?작업 그룹[:：]?\s*#(\d+)/)
  if (named && Number(named[1]) !== issue.number) return { action: 'integrate', group: Number(named[1]) }
  if (/(?:^|\n)\s*(?:[-*]\s+)?작업 그룹[:：]?\s*없음/.test(body)) return { action: 'ok' }
  for (const g of groups) {
    if (g.number === issue.number) continue
    const o = overlap(issue.title, g.title)
    if (o.shared >= 3 && o.ratio >= 0.5) return { action: 'block', group: g.number, shared: o.shared }
  }
  return { action: 'ok' }
}

// ───────────── GitHub(gh) 접근 — 시험은 WG_GH로 가짜 gh를 건다 ─────────────
const GH = () => process.env.WG_GH || 'gh'
const gh = (args, input) => execFileSync(GH(), args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] })
function repoName() {
  if (process.env.REPO || process.env.GITHUB_REPOSITORY) return process.env.REPO || process.env.GITHUB_REPOSITORY
  const url = execFileSync('git', ['config', '--get', 'remote.origin.url'], { encoding: 'utf8' }).trim()
  const m = url.match(/([^/:]+\/[^/]+?)(?:\.git)?$/)
  if (!m) throw new Error('저장소 이름을 알 수 없음')
  return m[1]
}
const call = (method, path, fields = {}) => {
  const args = ['api', '-X', method, path]
  for (const [k, v] of Object.entries(fields)) args.push('-f', Array.isArray(v) ? `${k}[]=${v[0]}` : `${k}=${v}`)
  const out = gh(args)
  return out.trim() ? JSON.parse(out) : null
}
const get = (path) => call('GET', path)
const names = (issue) => (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name))

function refResolvedFactory(repo, mergedNow = null) {
  const cache = new Map()
  return (ref) => {
    if (ref === mergedNow) return true
    if (!cache.has(ref)) {
      let ok = false
      try { ok = get(`repos/${repo}/pulls/${ref}`).merged === true } catch {
        try { ok = get(`repos/${repo}/issues/${ref}`).state === 'closed' } catch { ok = false }
      }
      cache.set(ref, ok)
    }
    return cache.get(ref)
  }
}

/** 그룹에 연결된 열린 PR 중 필수 검사가 실패했고 대표 결정 대기(needs-lee)가 아닌 것 — 고쳐야 하는 실행 가능 항목(검사 실패→수정→재검사 연결, D). */
function failingPrs(repo, groupNumber) {
  const out = []
  let prs = []
  try { prs = get(`repos/${repo}/pulls?state=open&per_page=100`) } catch { return out }
  for (const p of prs) {
    if (!linkedIssues(p.body).includes(groupNumber) || names(p).includes('needs-lee')) continue
    try {
      const runs = get(`repos/${repo}/commits/${p.head.sha}/check-runs?per_page=100`).check_runs ?? []
      // 같은 이름의 검사는 가장 최근 실행만 본다 — 다시 돌려 통과했으면 앞선 실패는 더 이상 막지 않는다(실행 시작 시각 순, 시각이 없으면 목록 순서).
      const latest = new Map()
      runs.map((r, i) => ({ r, i })).sort((a, b) => String(a.r.started_at ?? '').localeCompare(String(b.r.started_at ?? '')) || a.i - b.i).forEach(({ r }) => latest.set(r.name, r))
      const bad = [...latest.values()].filter((r) => r.conclusion === 'failure' || r.conclusion === 'timed_out').map((r) => r.name)
      if (bad.length) out.push({ pr: p.number, checks: [...new Set(bad)] })
    } catch { /* 조회 실패는 열림 방향 */ }
  }
  return out
}

/** 열린 PR(병합 직후 mergedNow 제외) 목록. 조회 실패는 열림 방향(없다고 본다). */
function openPrList(repo, mergedNow) {
  try { return get(`repos/${repo}/pulls?state=open&per_page=100`).filter((p) => p.number !== mergedNow) } catch { return [] }
}
/** 열린 PR들이 지금 고치는 파일들. */
function busyPathsOf(repo, prs) {
  const out = []
  for (const p of prs) { try { for (const f of get(`repos/${repo}/pulls/${p.number}/files?per_page=100`)) out.push(f.filename) } catch { /* 열림 방향 */ } }
  return out
}

export function groupState(repo, issue, mergedNow = null) {
  const items = parseChecklist(issue.body)
  const hasScope = items.some((i) => !i.done && i.scope?.length)
  const prs = openPrList(repo, mergedNow)
  const ev = evaluate(items, { resolved: refResolvedFactory(repo, mergedNow), busyPaths: hasScope ? busyPathsOf(repo, prs) : [], inFlight: new Set(prs.map((p) => linkedItem(p.body)).filter(Boolean)), prHeads: new Map(prs.map((p) => [p.number, p.head?.sha ?? ''])) })
  const failing = failingPrs(repo, issue.number)
  return { items, ev, failing, execCount: ev.exec.length + failing.length + (items.length === 0 ? 1 : 0) }
}

/** 이 이슈를 가리키는(Closes/Refs/작업 그룹) 열린 PR 번호들 — 이미 진행 중인 PR이 있으면 큐가 같은 이슈를 또 시작하지 않는다. 조회 실패는 열림 방향(없다고 본다). */
function openPrsLinking(repo, number) {
  try { return get(`repos/${repo}/pulls?state=open&per_page=100`).filter((p) => linkedIssues(p.body).includes(number)).map((p) => p.number) } catch { return [] }
}

/** master 맨 위 커밋의 운영 배포(vercel-deploy)가 성공했는지. 맨 위 커밋의 성공은 그 앞 커밋(후속 커밋에 밀려 자기 운영 검사가 돌지 않은 병합 포함)까지 배포된 상태를 검증한 것이다.
 *  조회 실패·성공 없음은 ok:false(닫지 않는 방향). */
export function opsFromHead(repo) {
  try {
    const head = get(`repos/${repo}/commits/master`).sha
    const runs = get(`repos/${repo}/actions/workflows/vercel-deploy.yml/runs?head_sha=${head}&status=success&per_page=1`).workflow_runs ?? []
    return runs.length ? { ok: true, sha: head, runId: String(runs[0].id) } : { ok: false, sha: head }
  } catch { return { ok: false, sha: '' } }
}

const listOpen = (repo, label) => get(`repos/${repo}/issues?labels=${encodeURIComponent(label)}&state=open&per_page=100`).filter((i) => !i.pull_request)

/** 세션 종료 판정: 실행 가능한 미완료 항목이 한 건이라도 있으면 막는다. */
export function stopGate(repo) {
  const lines = [], waiting = []
  for (const g of listOpen(repo, 'work-group')) {
    const s = groupState(repo, g)
    if (s.items.length === 0) lines.push(`작업 그룹 #${g.number} ${g.title}: 체크리스트가 없음 — 본문에 완료 조건 체크리스트를 먼저 적는다`)
    for (const it of s.ev.exec) lines.push(`작업 그룹 #${g.number} ${g.title}: ${it.text}`)
    for (const f of s.failing) lines.push(`작업 그룹 #${g.number}: PR #${f.pr} 필수 검사 실패(${f.checks.join(', ')}) — 원인 수정 후 재검사`)
    for (const it of s.ev.waiting) waiting.push(`#${g.number} ${it.text}`)
    for (const it of s.ev.serial) waiting.push(`#${g.number} ${it.text} — 같은 범위를 고치는 열린 PR이 끝나면 순차 진행`)
  }
  for (const q of listOpen(repo, 'ai-task')) {
    const n = names(q)
    if (n.includes('work-group') || n.includes('ai-task-running') || n.includes('needs-lee')) continue
    lines.push(`열린 ai-task #${q.number} ${q.title} — 큐가 아직 시작하지 않음`)
  }
  return { blocked: lines.length > 0, lines, waiting }
}

/** 세션이 끝났거나 종료 게이트가 3번 막은 뒤에도 실행 가능 항목이 남은 그룹을 큐(task-pickup)가 이어받게 한다: `ai-task` 라벨이 없으면 붙인다(라벨 이벤트·하루 1번 예약·운영 배포 성공 뒤가 집는다).
 *  실행 주체는 Claude 세션이 아니라 GitHub Actions의 기존 작업 큐다. 같은 그룹을 가리키는 열린 PR(승인 대기 포함)이 있어도 건너뛰지 않는다 — 대기 항목은 실행 가능에서 이미 빠져 있고, 독립 항목은 계속 진행한다. 이미 진행 중(`ai-task-running`)이면 건드리지 않는다. */
export function resume(repo) {
  const out = []
  for (const g of listOpen(repo, 'work-group')) {
    const n = names(g)
    if (n.includes('ai-task') || n.includes('ai-task-running') || n.includes('ai-task-hold')) continue
    const s = groupState(repo, g)
    if (s.execCount === 0) continue
    call('POST', `repos/${repo}/issues/${g.number}/labels`, { labels: ['ai-task'] })
    out.push(`#${g.number} 실행 가능 ${s.execCount}건 → 큐에 되돌림`)
  }
  return out
}

/** 큐 실행이 끝났을 때(성공): 작업 그룹 이슈의 시작 표시(`ai-task-running`)를 푼다 — 그룹은 PR이 병합될 때까지 표시가 남으면 다음 항목을 못 집는다. 항목 중복 시작은 `작업 항목: 키`가 막는다. 단순 이슈는 건드리지 않는다. */
export function releaseRunning(repo, number) {
  const issue = get(`repos/${repo}/issues/${number}`)
  if (!names(issue).includes('work-group')) return false
  try { call('DELETE', `repos/${repo}/issues/${number}/labels/ai-task-running`) } catch { /* 이미 없음 */ }
  return true
}

/** 큐 실행이 실패했을 때: 실패 원인을 이슈에 남기고 시작 표시를 풀어 다시 집히게 한다. 같은 원인으로 2번째 실패면 그 항목만 보류하고(그룹이면 첫 실행 가능 항목에 `(대기: 외부 · 반복 실패 보류)` 표시,
 *  단순 이슈면 `ai-task` 라벨을 떼고 `ai-task-hold`) 큐가 다음 작업으로 넘어가게 한다. 무한 반복·불필요한 비용 방지. */
export function recordFailure(repo, number, cause, item = '') {
  const key = String(cause).replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'unknown'
  const mark = `<!-- queue-fail:${key} -->`
  let prior = []
  try { prior = get(`repos/${repo}/issues/${number}/comments?per_page=100`).map((c) => String(c.body ?? '')).filter((b) => b.startsWith('<!-- queue-fail:')) } catch { /* 열림 방향 */ }
  const sameBefore = prior.length > 0 && prior[prior.length - 1].startsWith(mark)
  try { call('DELETE', `repos/${repo}/issues/${number}/labels/ai-task-running`) } catch { /* 이미 없음 */ }
  if (!sameBefore) {
    call('POST', `repos/${repo}/issues/${number}/comments`, { body: `${mark}\nClaude 작업 실패(원인: ${key}) — 다음 예약·이벤트 실행에서 다시 시도합니다. 같은 원인으로 한 번 더 실패하면 이 항목만 보류하고 다음 작업으로 넘어갑니다.` })
    return { held: false, key }
  }
  const issue = get(`repos/${repo}/issues/${number}`)
  const items = parseChecklist(issue.body)
  if (items.length) {
    // 실제로 실패한 항목(큐가 고른 항목 키)을 보류한다 — 키가 없거나 못 찾을 때만 첫 실행 가능 항목.
    const first = (item && items.find((i) => !i.done && !i.wait && !i.ongoing && itemKey(i.text) === item)) || items.find((i) => !i.done && !i.wait && !i.ongoing)
    if (first) {
      const body = String(issue.body).split('\n').map((l) => (l.includes(first.text) && /\[ \]/.test(l) ? `${l} (대기: 외부 · 반복 실패 보류: ${key})` : l)).join('\n')
      call('PATCH', `repos/${repo}/issues/${number}`, { body })
    }
  } else {
    try { call('DELETE', `repos/${repo}/issues/${number}/labels/ai-task`) } catch { /* 이미 없음 */ }
    call('POST', `repos/${repo}/issues/${number}/labels`, { labels: ['ai-task-hold'] })
  }
  call('POST', `repos/${repo}/issues/${number}/comments`, { body: `${mark}\n같은 원인(${key})으로 2번 실패해 이 항목만 보류했습니다(다른 항목은 계속 진행). 원인이 풀리면 보류 표시를 지우거나 \`ai-task-hold\` 라벨을 떼면 다시 집힙니다.` })
  return { held: true, key }
}

/** 큐가 이번에 수행할 항목(그룹의 첫 실행 가능 항목) — 판정(pickable)·실행·실패·완료가 같은 키로 이어진다. 그룹이 아니면 null. */
export function nextItem(repo, number) {
  const issue = get(`repos/${repo}/issues/${number}`)
  if (!names(issue).includes('work-group')) return null
  const s = groupState(repo, issue)
  const it = s.ev.exec[0]
  return it ? { key: itemKey(it.text), text: it.text } : null
}

/** 대표 결정 대기로 읽는 글(라벨이 아닌 글) — 낱말 목록을 늘리는 대신 줄 단위 한 규칙: 한 줄에 대표(대표·Lee)와 결정·승인·판단·확인·대기·보류·Approve가 함께 있으면 대기로 본다
 *  (정식 표기 `(대기: 대표 …)`·needs-lee 포함). 넓게 잡는다 — 잘못 잡으면 초안으로 남을 뿐이고(사람이 Ready), 놓치면 대표 결정 없이 병합된다. 제목·본문·항목 글 모두 같은 기준. */
const OWNER = /대표|\bLee\b/i, DECIDE = /결정|승인|판단|확인|대기|보류|approve/i
export const ownerWait = (text = '') => String(text).split('\n').some((l) => /needs-lee/i.test(l) || (OWNER.test(l) && DECIDE.test(l)))
/** PR을 초안으로 묶어 둔다는 본문 문장: 한 줄에 PR과 Draft(초안)가 함께 있으면 그룹 전체 보류로 본다('모든 PR은 Draft' 등 — 표현이 달라도). */
const groupDraft = (body = '') => String(body).split('\n').some((l) => /PR/i.test(l) && /draft|초안/i.test(l))

/** 작업 큐가 집은 작업(이슈 + 그룹이면 항목 키)이 일반 작업인지 — 아니면 보류 사유, 일반 작업이면 null.
 *  큐가 집을 때(기록)와 승인 게이트가 Ready 전환·병합 직전(현재 상태 재확인)에 같은 함수를 쓴다. 확인할 수 없으면 보류다.
 *  입력은 큐 코드가 아는 것(이슈 번호로 조회한 현재 이슈, 큐가 정한 항목 키)뿐이다 — AI가 쓴 PR 본문·댓글은 보지 않는다. */
export function taskHold(issue, itemKey = '') {
  if (!issue || issue.pull_request) return '이슈를 확인할 수 없음'
  if (issue.state && issue.state !== 'open') return `#${issue.number} 닫힘`
  if (names(issue).includes('needs-lee')) return `#${issue.number} \`needs-lee\`(대표 결정 대기)`
  if (ownerWait(issue.title)) return `#${issue.number} 제목에 대표 결정 대기 표시`
  const body = String(issue.body ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const items = parseChecklist(body)
  if (groupDraft(body)) return `#${issue.number} 본문이 PR을 Draft(초안)로 두라고 적음`
  if (!names(issue).includes('work-group') && !items.length) return ownerWait(body) ? `#${issue.number} 본문에 대표 결정 대기 표시` : null
  // 그룹 본문의 항목 밖 글(머리말·맺음말)에 대표 결정 대기가 적혀 있으면 그룹 전체를 보류로 본다(어느 항목에 걸리는지 코드가 알 수 없다).
  if (ownerWait(body.split('\n').filter((l) => !ITEM.test(l)).join('\n'))) return `작업 그룹 #${issue.number} 본문(항목 밖)에 대표 결정 대기 표시`
  if (!/^[0-9a-f]{8}$/.test(itemKey)) return `작업 그룹 #${issue.number}: 어느 항목인지 기록 없음`
  const same = items.filter((i) => keyOf(i.text) === itemKey); const it = same[0]
  if (same.length > 1) return `작업 그룹 #${issue.number}: 항목 ${itemKey}이(가) 여러 개(어느 것인지 알 수 없음)`
  if (!it) return `작업 그룹 #${issue.number}: 항목 ${itemKey}을(를) 찾을 수 없음`
  if (it.done) return `작업 그룹 #${issue.number}: 항목 ${itemKey}은(는) 이미 완료 표시`
  if (it.wait || ownerWait(it.text)) return `작업 그룹 #${issue.number}: 항목 ${itemKey}이(가) 대기 중(${it.wait?.kind ?? '대표'})`
  return null
}
/** 이슈를 그룹에 통합할 때 그룹에 넣는 항목 줄 — 대표 결정 대기(라벨·제목·본문 표시)는 `(대기: 대표)`로 옮겨 적는다(통합으로 보류가 사라지지 않게: 큐가 집지 않고, 자동 Ready도 하지 않는다). */
export function integratedLine(issue) {
  const hold = names(issue).includes('needs-lee') || ownerWait(issue.title) || ownerWait(issue.body)
  return `- [ ] #${issue.number} ${issue.title} (통합된 추가 지시)${hold ? ' (대기: 대표)' : ''}`
}

/** 큐가 이 이슈를 시작해도 되는지: 0 가능 / 3 기존 그룹에 통합함 / 4 같은 목적 그룹이 있어 보류 / 5 실행 가능 항목 없음. */
export function pickable(repo, number) {
  const issue = get(`repos/${repo}/issues/${number}`)
  const groups = listOpen(repo, 'work-group')
  if (!names(issue).includes('work-group')) {
    const d = splitDecision(issue, groups)
    if (d.action === 'integrate') {
      const g = get(`repos/${repo}/issues/${d.group}`)
      const body = `${g.body ?? ''}\n${integratedLine(issue)}\n`
      call('PATCH', `repos/${repo}/issues/${d.group}`, { body })
      call('POST', `repos/${repo}/issues/${number}/comments`, { body: `같은 목적의 작업이라 작업 그룹 #${d.group}의 체크리스트에 통합했습니다(따로 시작하지 않음). 진행은 #${d.group}에서 봅니다.` })
      call('PATCH', `repos/${repo}/issues/${number}`, { state: 'closed', state_reason: 'not_planned' })
      return { code: 3, why: `#${number} → 그룹 #${d.group}에 통합` }
    }
    if (d.action === 'block') {
      call('POST', `repos/${repo}/issues/${number}/comments`, { body: `열린 작업 그룹 #${d.group}과 같은 목적으로 보여 따로 시작하지 않았습니다(공통 낱말 ${d.shared}개). 같은 작업이면 본문에 \`작업 그룹: #${d.group}\` 한 줄을 적고, 별개 작업이면 \`작업 그룹: 없음\` 한 줄을 적으세요.` })
      return { code: 4, why: `#${number}: 그룹 #${d.group}과 같은 목적으로 의심 — 시작 보류` }
    }
    const prs = openPrsLinking(repo, number)
    if (prs.length) return { code: 5, why: `#${number}: 이미 열린 PR ${prs.map((n) => '#' + n).join(', ')}가 이 이슈를 가리킴 — 같은 일을 또 시작하지 않음` }
    return { code: 0, why: `#${number}: 단독 작업` }
  }
  const s = groupState(repo, issue)
  // 실행 가능 항목도 막힌 항목도 없는데(운영 검증만 남음) 맨 위 커밋의 운영 검사가 이미 성공했으면 일을 시작하지 않고 그 자리에서 닫는다(후속 커밋에 밀려 완료 판정을 놓친 그룹을 큐가 다시 열지 않게)
  if (s.execCount === 0 && s.ev.waiting.length === 0) {
    const ops = opsFromHead(repo)
    if (ops.ok) { const c = complete(repo, { opsOk: true, runId: ops.runId, sha: ops.sha }); if (c.closed.includes(number)) return { code: 5, why: `그룹 #${number}: 운영 검사 성공 근거(${ops.sha.slice(0, 7)})가 있어 전체 완료로 닫음` } }
  }
  return s.execCount > 0 ? { code: 0, why: `그룹 #${number}: 실행 가능 ${s.execCount}건` } : { code: 5, why: `그룹 #${number}: 실행 가능 항목 없음(대기 ${s.ev.waiting.length}건)` }
}

/** 봇이 PR을 병합한 직후: 그룹을 닫지 않고 승인·병합 기록과 항목 상태를 남기며, 풀린 항목이 있으면 큐에 되돌린다. */
export function afterMerge(repo, pr) {
  const p = get(`repos/${repo}/pulls/${pr}`)
  const report = []
  let approver = '확인 못 함'
  try {
    const rv = get(`repos/${repo}/pulls/${pr}/reviews?per_page=100`).filter((r) => r.state === 'APPROVED')
    if (rv.length) approver = `${rv.at(-1).user?.login ?? '?'} ${rv.at(-1).submitted_at ?? ''}`.trim()
  } catch { /* 기록용 */ }
  for (const n of linkedIssues(p.body)) {
    const issue = get(`repos/${repo}/issues/${n}`)
    if (issue.pull_request || issue.state === 'closed') continue  // 이미 닫힌 이슈는 다시 기록·큐 복귀하지 않는다
    const labels = names(issue)
    const isGroup = labels.includes('work-group') || parseChecklist(issue.body).length > 0
    if (!isGroup) {
      // 체크리스트가 없는 단순 큐 이슈 — 예전 동작 그대로(큐가 시작한 이슈만 닫는다).
      if (labels.includes('ai-task-running')) { call('PATCH', `repos/${repo}/issues/${n}`, { state: 'closed', state_reason: 'completed' }); report.push(`#${n} 큐 이슈 종료`) }
      continue
    }
    const ik = linkedItem(p.body)
    const newBody = ik ? tickItem(tickMergedPr(issue.body, pr), ik, pr) : tickMergedPr(issue.body, pr)
    if (newBody !== issue.body) call('PATCH', `repos/${repo}/issues/${n}`, { body: newBody })
    const s = groupState(repo, { ...issue, body: newBody }, pr)
    const v = verdict(s.ev, { total: s.items.length, opsOk: false })
    const next = s.ev.exec.map((i) => `- ${i.text}`).join('\n') || '- 없음'
    call('POST', `repos/${repo}/issues/${n}/comments`, { body: `승인·병합 기록: PR #${pr}(${p.title}) 병합 — 승인 ${approver}. 그룹 상태: 실행 가능 ${s.execCount} · 대기 ${s.ev.waiting.length} · 완료 ${s.ev.done.length}${v === 'verify-pending' ? ` · 모든 항목 완료, 운영 검증 대기${s.ev.ops.length ? `(운영 항목 ${s.ev.ops.length}건)` : ''}(운영 검사 성공 뒤 같은 실행에서 자동 종료)` : ''}.\n다음 실행 가능:\n${next}\n(PR 병합은 그룹 완료가 아니라서 이슈를 닫지 않았습니다.)` })
    if (labels.includes('ai-task-running')) call('DELETE', `repos/${repo}/issues/${n}/labels/ai-task-running`)
    if (s.execCount > 0 && !labels.includes('ai-task')) call('POST', `repos/${repo}/issues/${n}/labels`, { labels: ['ai-task'] })
    report.push(`#${n} ${v} (실행 가능 ${s.execCount})`)
  }
  return report
}

/** 운영 검사가 이 커밋에서 성공한 뒤: 모든 항목이 끝난 그룹만 닫는다. 실행 가능·대기 항목이 있거나 운영 검증이 없으면 닫지 않는다. */
export function complete(repo, { opsOk, runId = '', sha = '' }) {
  const closed = []
  if (!opsOk) return { closed, why: '운영 검증 성공 근거 없음 — 닫지 않음' }
  for (const g of listOpen(repo, 'work-group')) {
    const s = groupState(repo, g)
    if (verdict(s.ev, { total: s.items.length, opsOk }) !== 'complete' || s.failing.length) continue
    // 운영 검증 항목(`(대기: 운영)`)은 이 성공이 채운다 — 사람이 성공 뒤에 따로 체크하거나 운영 검사를 다시 돌릴 필요가 없다
    if (s.ev.ops.length) call('PATCH', `repos/${repo}/issues/${g.number}`, { body: tickOps(g.body, `운영 검사 성공(${sha.slice(0, 7)}${runId ? `, 실행 ${runId}` : ''})`) })
    call('POST', `repos/${repo}/issues/${g.number}/comments`, { body: `전체 완료: 체크리스트 모든 항목 완료${s.ev.ongoing.length ? `(지속 업무 ${s.ev.ongoing.length}건은 완료 조건이 아님)` : ''} + 운영 검사 성공(${sha.slice(0, 7)}${runId ? `, 실행 ${runId}` : ''}).` })
    call('PATCH', `repos/${repo}/issues/${g.number}`, { state: 'closed', state_reason: 'completed' })
    closed.push(g.number)
  }
  return { closed }
}

// ───────────── CLI ─────────────
// 심볼릭 링크로 불려도(시험·체크아웃 경로) 직접 실행으로 인식한다 — 인식을 못 하면 판정 없이 조용히 통과하는 길이 된다.
const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })()
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2)
  const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined }
  try {
    const repo = opt('repo') || repoName()
    if (cmd === 'stop-gate') {
      const r = stopGate(repo)
      if (opt('json') !== undefined || rest.includes('--json')) console.log(JSON.stringify(r))
      else { for (const l of r.lines) console.log(l); for (const w of r.waiting) console.log(`(대기) ${w}`) }
      process.exit(r.blocked ? 2 : 0)
    } else if (cmd === 'resume') {
      for (const l of resume(repo)) console.log(l)
    } else if (cmd === 'release') {
      console.log(releaseRunning(repo, Number(opt('issue'))) ? '그룹 시작 표시 해제' : '단순 이슈 — 그대로')
    } else if (cmd === 'next-item') {
      const r = nextItem(repo, Number(opt('issue'))); if (r) { console.log(`${r.key}\t${r.text}`) }
    } else if (cmd === 'record-failure') {
      const r = recordFailure(repo, Number(opt('issue')), opt('cause') ?? 'unknown', opt('item') ?? ''); console.log(r.held ? `같은 원인(${r.key}) 2회 실패 — 보류` : `실패 기록(${r.key})`)
    } else if (cmd === 'task-hold') {
      // 큐가 집은 작업이 일반 작업인지(종료 코드 0 = 일반, 7 = 보류). 조회 실패는 아래 catch가 아니라 여기서 보류로 끝낸다(확인 못 하면 자동 진행 권한을 주지 않는다).
      let why
      try { why = taskHold(get(`repos/${repo}/issues/${Number(opt('issue'))}`), opt('item') ?? '') } catch (e) { why = `조회 실패: ${String(e.message).split('\n')[0]}` }
      console.log(why ?? '일반 작업'); process.exit(why ? 7 : 0)
    } else if (cmd === 'pickable') {
      const r = pickable(repo, Number(opt('issue')))
      console.log(r.why); process.exit(r.code)
    } else if (cmd === 'after-merge') {
      for (const l of afterMerge(repo, Number(opt('pr')))) console.log('::notice::작업 그룹 ' + l)
    } else if (cmd === 'complete') {
      // --ops-ok = 지금 성공한 운영 검사(vercel-deploy 마지막 단계) / --ops-from-head = master 맨 위 커밋의 운영 검사 성공 기록을 조회(작업 큐 예약 실행이 쓰는 안전망)
      const head = rest.includes('--ops-from-head') ? opsFromHead(repo) : null
      const r = head ? (head.ok ? complete(repo, { opsOk: true, runId: head.runId, sha: head.sha }) : { closed: [], why: '맨 위 커밋의 운영 검사 성공 기록 없음 — 닫지 않음' }) : complete(repo, { opsOk: rest.includes('--ops-ok'), runId: opt('run'), sha: opt('sha') ?? '' })
      console.log(r.closed.length ? `전체 완료로 닫은 그룹: ${r.closed.map((n) => '#' + n).join(', ')}` : (r.why ?? '닫을 그룹 없음'))
    } else { console.error('사용: work-group.mjs stop-gate|resume|release|next-item|record-failure|pickable|after-merge|complete'); process.exit(64) }
  } catch (e) {
    // 조회 실패는 위험 판정이 아니다 — 막지 않고(열림 방향) 사유를 남긴다.
    console.error(`::warning::work-group ${cmd}: ${String(e.message).split('\n')[0]}`)
    // stop-gate는 조회 실패를 종료 코드 3으로 알린다(막지는 않지만 훅이 '확인 못 한 채 종료'를 알리고 큐 재개를 맡긴다 — 조용히 통과해 방치되지 않게).
    process.exit(cmd === 'stop-gate' ? 3 : 0)
  }
}
