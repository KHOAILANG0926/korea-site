// 승인 자동 판정(JOBI scripts/decision-approval-gate.mjs의 방식을 korea-site 규모로 옮김, CLAUDE.md 8절 ①~⑤).
// 파일 이름이 아니라 실제 변경 내용으로 판정한다: ①보안·권한 ②DB 구조 ③비밀값 접근 확대 ④확정 정책·결정 문서·게이트 자신 ⑤새 쓰기(운영 DB·외부)·결제.
// 하나라도 해당하면 Lee의 현재 커밋 Approve가 있어야 병합하고, 해당이 없으면 필수 검사(checks·deploy) 통과 뒤 자동 병합한다.
// 판단 불가(변경 내용을 못 받음)는 위험이 아니라 대기다 — 승인을 요청하지 않고 다음 실행에서 다시 본다. 새 승인 시스템은 없다(기존 GitHub Approve·ci·deploy).
import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

export const OWNER = 'KHOAILANG0926'
const COMMON_ENV = new Set(['NODE_ENV', 'MODE', 'DEV', 'PROD', 'BASE_URL', 'SSR', 'CI'])
const ENV_RE = /(?:process\.env\.|import\.meta\.env\.)([A-Z][A-Z0-9_]*)|secrets\.([A-Z][A-Z0-9_]*)/g
const WRITE_RE = /method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]|\.(?:insert|upsert|delete|update)\(/
const PAY_RE = /stripe|payment|checkout\.session|결제/i
const isTest = (p) => /\.test\.[mc]?[jt]sx?$|\.pglite\.test\.mjs$|(^|\/)tests\//.test(p)
const isComment = (l) => /^\s*(#|\/\/|\*|\/\*|<!--)/.test(l) || !l.trim()

const added = (f) => String(f.patch ?? '').split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1))
const removed = (f) => String(f.patch ?? '').split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')).map((l) => l.slice(1))

/** 변경 파일 목록 → { pending: 이유[], manual: [{n, why}] }. ctx.readBase(path)=기준(master) 파일 내용(없으면 null), ctx.baseHas(text)=기준 저장소 어디든 그 글자가 있는지. */
export function classify(files, ctx) {
  const manual = []; const pending = []
  const hit = (n, why) => manual.push({ n, why })
  for (const f of files) {
    const p = f.filename
    // 지우기·이름 바꾸기도 내용이 있는 변경이다. patch가 없는 것은 큰 파일·바이너리라 판단 불가.
    if (typeof f.patch !== 'string' && f.status !== 'removed' && f.status !== 'renamed' && !/\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(p)) { pending.push(`${p}: 변경 내용을 받지 못함`); continue }
    const add = added(f); const rem = removed(f)
    const addCode = add.filter((l) => !isComment(l))
    // ④ 확정 정책·결정 문서·게이트 자신
    if (/^(CLAUDE\.md|AGENTS\.md|\.github\/CODEOWNERS)$/.test(p) || p.startsWith('docs/decisions/')) { hit(4, `${p}: 확정 정책·결정 문서`); continue }
    if (p === 'scripts/approval-gate.mjs' || p === '.github/workflows/approval-gate.yml') { hit(4, `${p}: 승인 판정 장치 자체`); continue }
    // ② DB 구조(migration은 정의상 구조 변경), ① 보안·권한(RLS·정책·권한 줄)
    if (p.startsWith('supabase/migrations/')) {
      hit(2, `${p}: DB migration`)
      if (addCode.some((l) => /\b(policy|grant|revoke|row level security|security definer|is_admin|role)\b/i.test(l))) hit(1, `${p}: 권한·정책 줄 포함`)
      continue
    }
    if (p.startsWith('supabase/') && !isTest(p) && !/_production_check\.sql$/.test(p)) { hit(1, `${p}: Supabase 설정·함수`); continue }
    if (/^src\/platform\/auth\//.test(p) && !isTest(p) && addCode.length + rem.filter((l) => !isComment(l)).length > 0) { hit(1, `${p}: 인증 코드`); continue }
    // ③ 비밀값 접근 확대: 기준 저장소에 없던 환경변수·시크릿 이름, 쓰기 권한·환경·위험 트리거
    const isWorkflow = p.startsWith('.github/workflows/')
    if (isWorkflow) {
      const base = ctx.readBase(p)
      const privileged = /secrets\./.test(base ?? '') || add.some((l) => /secrets\./.test(l))
      const changed = addCode.length + rem.filter((l) => !isComment(l)).length > 0
      if (changed && privileged) { hit(3, `${p}: 비밀값을 쓰는 워크플로의 변경`); continue }
      if (addCode.some((l) => /(contents|pull-requests|actions|id-token|deployments|statuses|checks):\s*write|^\s*environment:|pull_request_target|workflow_run/.test(l))) { hit(3, `${p}: 쓰기 권한·환경·위험 트리거 추가`); continue }
    }
    if (!isTest(p)) {
      const names = new Set(); for (const l of addCode) for (const m of l.matchAll(ENV_RE)) { const n = m[1] ?? m[2]; if (!COMMON_ENV.has(n) && !n.startsWith('GITHUB_')) names.add(n) }
      const fresh = [...names].filter((n) => !ctx.baseHas(n))
      if (fresh.length) { hit(3, `${p}: 새 환경변수·시크릿 이름 ${fresh.join(', ')}`); continue }
    }
    // ⑤ 새 쓰기(서버 함수·운영 도구가 운영 DB·외부에 쓰기를 새로 하게 됨)·결제
    if (/^(api|scripts\/ops|scripts\/crawl)\//.test(p) && !isTest(p)) {
      const base = ctx.readBase(p)
      const newWrite = addCode.some((l) => WRITE_RE.test(l)) && !(base != null && WRITE_RE.test(base))
      if (newWrite) { hit(5, `${p}: 새 쓰기 호출(${base == null ? '새 파일' : '기존에 없던 쓰기'})`); continue }
      if (addCode.some((l) => PAY_RE.test(l)) && !(base != null && PAY_RE.test(base))) { hit(5, `${p}: 결제 관련 새 코드`); continue }
    }
  }
  return { manual, pending }
}

/** 판정: 승인 필요 여부와 병합 가능 여부. checks = 필수 검사 이름 → 결론. */
export function decide({ files, labels = [], draft = false, approvedAtHead = false, checks = {}, required = ['checks', 'deploy'], ctx }) {
  const { manual, pending } = classify(files, ctx)
  if (labels.includes('needs-lee')) manual.push({ n: 0, why: '`needs-lee` 라벨(Lee 결정 대기)' })
  const needsLee = manual.length > 0
  const failed = required.filter((r) => checks[r] && checks[r] !== 'success')
  const missing = required.filter((r) => !checks[r])
  let state; let text
  if (pending.length) { state = 'pending'; text = `판정 대기(승인 요청 아님): ${pending[0]}` }
  else if (needsLee && !approvedAtHead) { state = 'pending'; text = `Lee Approve 필요(${[...new Set(manual.map((m) => m.n))].join('·')}): ${manual[0].why}` }
  else { state = 'success'; text = needsLee ? 'Lee Approve 확인됨' : '승인 불필요(일반 변경) — 필수 검사 통과 후 자동 병합' }
  const mergeable = state === 'success' && !draft && !failed.length && !missing.length
  return { needsLee, manual, pending, state, text, mergeable, failed, missing }
}

// ---- 실행(워크플로) ----
const baseCtx = () => ({
  readBase: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null),
  baseHas: (t) => spawnSync('git', ['grep', '-q', '-F', '--', t], { encoding: 'utf8' }).status === 0,
})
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
  const reviews = await all(`/repos/${repo}/pulls/${number}/reviews`)
  const last = new Map(); for (const r of reviews) if (r.state !== 'COMMENTED') last.set(r.user.login, r)
  const approvedAtHead = last.get(OWNER)?.state === 'APPROVED' && last.get(OWNER)?.commit_id === pr.head.sha
  const runs = (await gh(`/repos/${repo}/commits/${pr.head.sha}/check-runs?per_page=100`)).check_runs
  const checks = {}; for (const r of runs) checks[r.name] = r.status === 'completed' ? r.conclusion : 'pending'
  const d = decide({ files, labels: pr.labels.map((l) => l.name), draft: pr.draft, approvedAtHead, checks, ctx: baseCtx() })
  return { pr, d }
}

export async function runPr(repo, number) {
  const e = await evaluate(repo, number); if (!e) return
  const { pr, d } = e
  await gh(`/repos/${repo}/statuses/${pr.head.sha}`, { method: 'POST', body: JSON.stringify({ state: d.state, context: 'approval-gate', description: d.text.slice(0, 140) }) })
  // 승인이 필요한 PR에만, 이유를 PR 댓글 한 곳에 남긴다(AI가 따로 판단해 승인을 요청하지 않게 — 요청 근거는 이 목록).
  const marker = '<!-- approval-gate -->'
  const body = d.needsLee ? `${marker}\n**Lee Approve 필요** (현재 커밋 ${pr.head.sha.slice(0, 7)})\n${d.manual.map((m) => `- ${m.n ? `${'①②③④⑤'[m.n - 1]} ` : ''}${m.why}`).join('\n')}\n\n_자동 판정(scripts/approval-gate.mjs). 이 목록에 없는 PR은 승인 없이 필수 검사 후 자동 병합됩니다._` : `${marker}\n승인 불필요(일반 변경). 필수 검사(${['checks', 'deploy'].join('·')}) 통과 후 자동 병합됩니다.`
  const comments = await all(`/repos/${repo}/issues/${number}/comments`)
  const mine = comments.find((c) => c.body?.startsWith(marker))
  if (!mine || mine.body !== body) {
    if (mine) await gh(`/repos/${repo}/issues/comments/${mine.id}`, { method: 'PATCH', body: JSON.stringify({ body }) })
    else await gh(`/repos/${repo}/issues/${number}/comments`, { method: 'POST', body: JSON.stringify({ body }) })
  }
  console.log(`PR #${number}: ${d.state} needsLee=${d.needsLee} mergeable=${d.mergeable} failed=[${d.failed}] missing=[${d.missing}] — ${d.text}`)
  if (!d.mergeable) return
  const m = await gh(`/repos/${repo}/pulls/${number}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'merge', sha: pr.head.sha }), okStatus: [405, 409] })
  if (m?.merged) {
    console.log(`PR #${number}: 병합됨 ${m.sha.slice(0, 7)}`)
    // GITHUB_TOKEN 병합은 push 트리거 배포를 깨우지 않으므로 배포를 직접 부른다(workflow_dispatch는 허용됨).
    await gh(`/repos/${repo}/actions/workflows/vercel-deploy.yml/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'master' }) })
  } else console.log(`PR #${number}: 병합 보류 — ${m?.message ?? '알 수 없음'}`)
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const repo = process.env.GITHUB_REPOSITORY; const arg = process.argv[2]
  const nums = arg && arg !== 'all' ? [Number(arg)] : (await all(`/repos/${repo}/pulls?state=open`)).map((p) => p.number)
  for (const n of nums) await runPr(repo, n).catch((err) => console.log(`PR #${n}: 오류 ${err.message}(다음 실행에서 다시)`))
}
