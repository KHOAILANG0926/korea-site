// 승인 게이트 실행 시험(병합 전 검증): 실제 approval-gate.mjs를 프로세스로 실행하고, GitHub API 자리에 가짜 서버를 둔다(네트워크·열쇠 없음).
// 요구사항 미충족·검증 없음 → 승인 요청 차단 / 검증 실패 → 수정 항목 생성 / 코드 변경 → 재검증 / 통과 뒤에만 승인 요청 / 같은 커밋 반복 요청 없음을 실행 결과(API 호출 기록)로 확인한다.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { execFile } from 'node:child_process'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '..')
const SHA1 = '1'.repeat(40), SHA2 = '2'.repeat(40)
type Call = { m: string; p: string; b: Record<string, unknown> }
let srv: Server, port = 0
const st = { sha: SHA1, comments: [] as { id: number; created_at: string; user: { login: string }; body: string }[], runs: [] as unknown[], group: { number: 41, body: '- [x] 완료', labels: [{ name: 'work-group' }] }, calls: [] as Call[], nextId: 100, files: [] as unknown[], reviews: [] as unknown[], jobs: [] as unknown[], mergeable: null as boolean | null, mergeFail: '', draft: false, author: 'viecganban-bot', prBody: '- 작업 그룹: #41', prLabels: [] as { name: string }[], issue9: null as null | Record<string, unknown>, gql: true, group41: {} as Record<string, unknown> }
const DOC = [{ filename: '.github/CODEOWNERS', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' }]
const reset = () => { st.sha = SHA1; st.comments = []; st.runs = []; st.group.body = '- [x] 완료'; st.group.labels = [{ name: 'work-group' }]; st.calls = []; st.files = DOC; st.reviews = []; st.jobs = []; st.mergeable = null; st.mergeFail = ''; st.draft = false; st.author = 'viecganban-bot'; st.prBody = '- 작업 그룹: #41'; st.prLabels = []; st.issue9 = null; st.gql = true; st.group41 = {} }

beforeAll(async () => {
  srv = createServer((req, res) => {
    let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://x'); const p = u.pathname.replace('/repos/o/r', ''); const m = req.method ?? 'GET'; const b = raw ? JSON.parse(raw) : {}
      const send = (o: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (m !== 'GET') st.calls.push({ m, p, b })
      if (m === 'GET' && p === '/pulls/7') return send({ number: 7, state: 'open', draft: st.draft, user: { login: st.author }, node_id: 'PR_7', head: { sha: st.sha, ref: 'claude/task-1' }, labels: st.prLabels, body: st.prBody, title: 't', mergeable: st.mergeable })
      if (m === 'GET' && p === '/pulls/7/files') return send(st.files)
      if (m === 'GET' && p === '/pulls/7/reviews') return send(st.reviews)
      if (m === 'PUT' && p === '/pulls/7/merge') return st.mergeFail ? send({ message: st.mergeFail }, 405) : send({ merged: true, sha: st.sha })
      if (m === 'GET' && p === '/pulls/7/comments') return send([])
      if (m === 'GET' && p.startsWith('/commits/')) return send({ check_runs: [{ name: 'checks', status: 'completed', conclusion: 'success' }, { name: 'deploy', status: 'completed', conclusion: 'success' }] })
      if (m === 'GET' && p === '/issues/7/comments') return send(st.comments)
      if (m === 'GET' && p.startsWith('/actions/workflows/claude-task.yml/runs')) return send({ workflow_runs: st.runs })
      if (m === 'GET' && /^\/actions\/runs\/\d+\/jobs$/.test(p)) return send({ jobs: st.jobs })
      if (m === 'POST' && p === '/graphql') { if (!st.gql) return send({ errors: [{ message: 'Resource not accessible' }] }); st.draft = false; return send({ data: { markPullRequestReadyForReview: { pullRequest: { isDraft: false } } } }) }
      if (m === 'GET' && p === '/issues/9' && st.issue9) return send(st.issue9)
      if (m === 'GET' && p === '/issues/41') return send({ number: 41, state: 'open', title: '그룹', body: st.group.body, labels: st.group.labels, ...st.group41 })
      if (m === 'PATCH' && p === '/issues/41') { st.group.body = String(b.body); return send({}) }
      if (m === 'POST' && p === '/issues/41/labels') { st.group.labels.push({ name: 'ai-task' }); return send({}) }
      if (m === 'POST' && p === '/issues/7/comments') { const c = { id: st.nextId++, created_at: new Date().toISOString(), user: { login: 'github-actions[bot]' }, body: String(b.body) }; st.comments.push(c); return send(c) }
      if (m === 'PATCH' && p.startsWith('/issues/comments/')) { const c = st.comments.find((x) => `/issues/comments/${x.id}` === p); if (c) c.body = String(b.body); return send({}) }
      return send({}, m === 'GET' ? 404 : 200)
    })
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => { port = (srv.address() as { port: number }).port; r() }))
})
afterAll(() => { srv.close() })

const gate = () => new Promise<{ out: string; calls: Call[] }>((done) => { st.calls = []; execFile(process.execPath, ['scripts/approval-gate.mjs', '7'], { cwd: ROOT, env: { ...process.env, GH_API: `http://127.0.0.1:${port}`, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't', WG_GH: 'false', GATE_MERGE_RETRY_MS: '0' } }, (_e, so, se) => done({ out: so + se, calls: [...st.calls] })) })   // 비동기 실행(같은 프로세스의 가짜 서버가 응답해야 함)
const review = (sha: string, findings: number, req: string) => st.comments.push({ id: st.nextId++, created_at: new Date().toISOString(), user: { login: 'claude[bot]' }, body: `<!-- claude-fallback-review -->\nsha: ${sha}\nfindings: ${findings}\nrequirements: ${req}\n본문` })
const posted = (calls: Call[], needle: string) => calls.filter((c) => c.m === 'POST' && c.p === '/issues/7/comments' && JSON.stringify(c.b).includes(needle))

describe('승인 게이트 실행: 독립 검증 → 승인 요청 순서', () => {
  it('필수 검사가 모두 통과해도 검증 결과가 없으면 승인 요청 없이 검증만 요청한다(같은 커밋에 한 번)', async () => {
    reset()
    const a = await gate()
    expect(a.out).toContain('독립 검증 대기'); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0)
    expect(posted(a.calls, 'review-requested:' + SHA1 + ':1').length).toBe(1); expect(a.calls.some((c) => c.p.endsWith('/claude-task.yml/dispatches') && JSON.stringify(c.b).includes('"review_pr":"7"'))).toBe(true)
    const b = await gate()   // 같은 커밋 다시 판정(다른 이벤트로 게이트가 또 돎)
    expect(posted(b.calls, 'review-requested').length).toBe(0); expect(b.calls.filter((c) => c.p.endsWith('/dispatches')).length).toBe(0)
  })
  it('요구사항 미충족·지적 → 승인 요청 차단 + 같은 작업 그룹에 수정 항목(큐가 이어받음)', async () => {
    reset(); review(SHA1, 0, 'unmet')
    const a = await gate()
    expect(a.out).toContain('독립 검증 실패'); expect(a.out).toContain('요구사항'); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0)
    expect(st.group.body).toContain('PR #7 독립 검증 지적 수정(1111111)'); expect(st.group.labels.map((l) => l.name)).toContain('ai-task')
    await gate(); expect(st.group.body.match(/독립 검증 지적 수정\(1111111\)/g)?.length).toBe(1)   // 같은 커밋에 항목 중복 없음
  })
  it('코드를 고쳐 새 커밋이 되면 이전 검증은 무효 → 재검증 요청 → 통과 뒤에만 승인 요청, 반복 요청 없음, 수정 항목 완료 표시', async () => {
    reset(); review(SHA1, 2, 'met'); await gate()
    st.sha = SHA2   // 수정 커밋
    const a = await gate()
    expect(a.out).toContain('무효'); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0); expect(posted(a.calls, 'review-requested:' + SHA2 + ':1').length).toBe(1)
    review(SHA2, 0, 'met')
    const b = await gate()
    expect(posted(b.calls, 'Lee Approve 필요').length).toBe(1); expect(b.out).toContain('Lee Approve 필요')
    expect(st.group.body).toMatch(/- \[x\] PR #7 독립 검증 지적 수정\(1111111\).*재검증 통과/)
    const c = await gate()
    expect(posted(c.calls, 'Lee Approve 필요').length).toBe(0); expect(c.calls.filter((x) => x.m === 'PATCH' && x.p.startsWith('/issues/comments/')).length).toBe(0)   // 같은 커밋 승인 요청 반복 없음
  })
  it('검증 실행이 2번 실패하면 그 PR만 보류(승인 요청·추가 요청 없음)', async () => {
    reset()
    await gate()
    st.runs = [{ display_title: '독립 검증 PR #7', status: 'completed', conclusion: 'failure', created_at: new Date(Date.now() + 5000).toISOString() }]
    const a = await gate(); expect(posted(a.calls, 'review-requested:' + SHA1 + ':2').length).toBe(1)
    st.comments[st.comments.length - 1].created_at = new Date(Date.now() - 1000).toISOString()
    st.runs = [{ display_title: '독립 검증 PR #7', status: 'completed', conclusion: 'failure', created_at: new Date(Date.now() + 9000).toISOString() }]
    const b = await gate(); expect(b.out).toContain('2번'); expect(posted(b.calls, 'Lee Approve 필요').length).toBe(0); expect(posted(b.calls, 'review-requested').length).toBe(0)
  })
})

describe('승인 게이트 실행: 병합 뒤 배포·DB 적용 시작', () => {
  // GITHUB_TOKEN 병합은 push 트리거를 깨우지 않는다 — 2026-12-12 PR #56(첫 관리자 지정 migration)이 병합됐는데 migrations-apply가 돌지 않았다.
  const started = (calls: Call[]) => calls.filter((c) => c.m === 'POST' && c.p.endsWith('/dispatches') && !c.p.includes('claude-task')).map((c) => c.p.replace('/actions/workflows/', '').replace('/dispatches', ''))
  const approve = () => { st.reviews = [{ user: { login: 'KHOAILANG0926' }, state: 'APPROVED', commit_id: st.sha, submitted_at: new Date().toISOString() }] }
  it('migration을 바꾼 PR이 병합되면 배포와 DB 적용을 둘 다 부른다', async () => {
    reset(); st.files = [{ filename: 'supabase/migrations/20990101000000_x.sql', status: 'added', patch: '@@ -0,0 +1 @@\n+select 1;' }]; review(SHA1, 0, 'met'); approve()
    const a = await gate()
    expect(a.out).toContain('병합됨'); expect(started(a.calls)).toEqual(['vercel-deploy.yml', 'migrations-apply.yml'])
    expect(a.calls.filter((c) => c.p.endsWith('/dispatches')).every((c) => (c.b as { ref?: string }).ref === 'master')).toBe(true)
  })
  it('migration과 무관한 PR이 병합되면 배포만 부른다', async () => {
    reset(); review(SHA1, 0, 'met'); approve()
    const a = await gate()
    expect(a.out).toContain('병합됨'); expect(started(a.calls)).toEqual(['vercel-deploy.yml'])
  })
  it('승인 대기로 병합되지 않으면 아무것도 부르지 않는다', async () => {
    reset(); st.files = [...DOC, { filename: 'supabase/migrations/20990101000000_x.sql', status: 'added', patch: '@@ -0,0 +1 @@\n+select 1;' }]; review(SHA1, 0, 'met')
    const a = await gate()
    expect(a.out).not.toContain('병합됨'); expect(started(a.calls)).toEqual([])
  })
})

describe('승인 게이트 실행: 검증 실행이 결과 없이 끝났는데 실행 전체는 아직 진행 중(게이트를 부른 잡이 그 실행 안에 있음)', () => {
  const inRun = () => { st.runs = [{ id: 5, display_title: '독립 검증 PR #7', status: 'in_progress', conclusion: null, created_at: new Date(Date.now() + 5000).toISOString() }] }
  it('검증·게시 잡이 끝났으면 기다리지 않고 한 번 다시 요청한다', async () => {
    reset(); await gate(); inRun()
    st.jobs = [{ name: 'review', status: 'completed', conclusion: 'failure' }, { name: 'review-publish', status: 'completed', conclusion: 'skipped' }, { name: 'review-gate', status: 'in_progress', conclusion: null }]
    const b = await gate()
    expect(posted(b.calls, 'review-requested:' + SHA1 + ':2').length).toBe(1); expect(b.calls.some((c) => c.p.endsWith('/claude-task.yml/dispatches'))).toBe(true)
  })
  it('검증 잡이 아직 돌고 있으면 다시 요청하지 않는다', async () => {
    reset(); await gate(); inRun()
    st.jobs = [{ name: 'review', status: 'in_progress', conclusion: null }, { name: 'review-publish', status: 'queued', conclusion: null }]
    const b = await gate()
    expect(posted(b.calls, 'review-requested').length).toBe(0); expect(b.calls.filter((c) => c.p.endsWith('/dispatches')).length).toBe(0)
  })
})

describe('승인 게이트 실행: 승인 프로세스 정상화(대표 2026-12-13 완료 기준 세 가지)', () => {
  const approve = () => { st.reviews = [{ user: { login: 'KHOAILANG0926' }, state: 'APPROVED', commit_id: st.sha, submitted_at: new Date().toISOString() }] }
  const status = (calls: Call[]) => calls.filter((c) => c.m === 'POST' && c.p.startsWith('/statuses/')).map((c) => c.b as { state: string; description: string })
  it('② 검증을 마친 뒤 요청: 초안(고치는 중) PR에는 독립 검증을 요청하지 않고, Ready가 된 커밋에만 한 번 요청한다', async () => {
    reset(); st.draft = true
    const a = await gate(); expect(posted(a.calls, 'review-requested').length).toBe(0); expect(a.calls.filter((c) => c.p.endsWith('/dispatches')).length).toBe(0)
    st.sha = SHA2; const b = await gate(); expect(posted(b.calls, 'review-requested').length).toBe(0)   // 초안에 커밋이 더 쌓여도 검증 비용 없음
    st.draft = false; const c = await gate(); expect(posted(c.calls, 'review-requested:' + SHA2 + ':1').length).toBe(1)
  })
  it('② 승인 시점: master와 충돌한 PR에는 독립 검증도 승인 요청도 나가지 않고, 충돌이 풀리면 그때 나간다', async () => {
    reset(); st.mergeable = false
    const a = await gate()
    expect(a.out).toContain('충돌'); expect(posted(a.calls, 'review-requested').length).toBe(0); expect(a.calls.filter((c) => c.p.endsWith('/dispatches')).length).toBe(0)
    review(SHA1, 0, 'met')
    const b = await gate(); expect(posted(b.calls, 'Lee Approve 필요').length).toBe(0); expect(status(b.calls).at(-1)?.state).toBe('failure')
    st.mergeable = true
    const c = await gate(); expect(posted(c.calls, 'Lee Approve 필요').length).toBe(1)
  })
  it('② 반복 승인 방지: 승인 요청 글이 승인 1회로 이어지는 것을 밝히고, 승인 뒤 병합이 보류되면 다시 승인하라고 하지 않고 다음 판정에서 스스로 병합한다', async () => {
    reset(); review(SHA1, 0, 'met')
    const a = await gate()
    expect(JSON.stringify(posted(a.calls, 'Lee Approve 필요')[0].b)).toContain('승인 1회로 이어지는 것(추가 승인 없음): 병합 → vercel-deploy 자동 시작 → 작업 그룹의 다음 항목 재개')
    approve(); st.mergeFail = 'Base branch was modified. Review and try the merge again.'
    const b = await gate()
    expect(b.out).toContain('병합 보류'); expect(status(b.calls).at(-1)).toMatchObject({ state: 'pending' }); expect(status(b.calls).at(-1)?.description).toContain('다시 승인 불필요')
    expect(posted(b.calls, 'Lee Approve 필요').length).toBe(0); expect(b.calls.filter((c) => c.p.endsWith('/dispatches')).length).toBe(0)
    expect(b.calls.filter((c) => c.m === 'PUT' && c.p === '/pulls/7/merge').length).toBe(2)   // 같은 실행에서 한 번만 더
    st.mergeFail = ''
    const c = await gate()   // 같은 승인 그대로(새 승인 없음)
    expect(c.out).toContain('병합됨'); expect(posted(c.calls, 'Lee Approve 필요').length).toBe(0)
  })
  it('③ 승인 이후 자동 재개: 병합되면 배포·DB 적용을 사람 없이 시작하고 무엇을 시작했는지 PR에 한 번 남긴다(작업 그룹 대기 항목 풀기는 work-group 시험)', async () => {
    reset(); st.files = [...DOC, { filename: 'supabase/migrations/20990101000000_x.sql', status: 'added', patch: '@@ -0,0 +1 @@\n+select 1;' }]; review(SHA1, 0, 'met'); approve()
    const a = await gate()
    expect(a.calls.filter((c) => c.p.endsWith('/dispatches')).map((c) => c.p.replace('/actions/workflows/', '').replace('/dispatches', ''))).toEqual(['vercel-deploy.yml', 'migrations-apply.yml'])
    const note = posted(a.calls, 'approval-gate-merged'); expect(note.length).toBe(1); expect(JSON.stringify(note[0].b)).toContain('자동 시작: vercel-deploy · migrations-apply')
    expect(a.out).toContain('병합됨')
  })
})

// 작업 큐 초안 자동 Ready(A안): 큐 코드가 PR에 직접 남긴 기록(일반 작업)만 근거로 하고, Ready 전환 직전·병합 직전에 큐 작업의 현재 상태를 다시 본다.
// 앞선 네 번의 독립 검증 불합격 사례를 그대로 넣는다.
describe('승인 게이트 실행: 작업 큐 초안 자동 Ready — 큐 기록만 근거, 대표 결정 대기 보호', () => {
  const PLAIN = [{ filename: 'src/x.ts', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' }]
  const KEY = 'aaaaaaaa'
  const rec = (o: { issue?: number; item?: string; normal?: boolean; branch?: string; by?: string } = {}) => st.comments.push({ id: st.nextId++, created_at: new Date().toISOString(), user: { login: o.by ?? 'claude[bot]' }, body: `<!-- queue-task -->\nissue: ${o.issue ?? 9}\nitem: ${o.item ?? '-'}\nnormal: ${o.normal ?? true}\nbranch: ${o.branch ?? 'claude/task-1'}\n\n설명` })
  const plainIssue = (o: Record<string, unknown> = {}) => ({ number: 9, state: 'open', title: '일반 작업', body: '설명', labels: [{ name: 'ai-task' }], ...o })
  const queueDraft = () => { reset(); st.files = PLAIN; st.draft = true; st.author = 'claude[bot]'; st.prBody = 'Closes #9'; st.issue9 = plainIssue() }
  const readied = (calls: Call[]) => calls.filter((c) => c.p === '/graphql').length
  const merged = (calls: Call[]) => calls.filter((c) => c.m === 'PUT' && c.p === '/pulls/7/merge').length
  const stays = async () => { const a = await gate(); expect(readied(a.calls)).toBe(0); expect(merged(a.calls)).toBe(0); return a }

  it('기준 1: 큐가 일반 작업으로 기록한 초안 + 필수 검사 통과 → Ready 전환 뒤 같은 실행에서 자동 병합(대표 승인 없음)', async () => {
    queueDraft(); rec()
    const a = await gate()
    expect(readied(a.calls)).toBe(1); expect(merged(a.calls)).toBe(1); expect(posted(a.calls, 'approval-gate-readied').length).toBe(1); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0)
  })
  it('큐 기록이 없으면 전환하지 않는다 — 사람·개발 세션의 초안, 기록 없는 예전 큐 초안(메신저 #68·#77 모양)', async () => {
    queueDraft(); await stays()                                                    // claude[bot] 초안이지만 기록 없음
    queueDraft(); st.prBody = 'Closes #41\n작업 그룹: #41'; await stays()           // 본문 연결만 있는 큐 초안(#68 모양)
    queueDraft(); rec(); st.author = 'viecganban-bot'; await stays()               // 개발 세션 초안
  })
  it('AI·외부인이 쓸 수 있는 글은 근거가 아니다 — 본문의 표시, 다른 계정의 기록, 다른 브랜치의 기록, 일반 작업 아님 기록', async () => {
    queueDraft(); st.prBody = '<!-- queue-task -->\nissue: 9\nitem: -\nnormal: true\nbranch: claude/task-1'; await stays()
    queueDraft(); rec({ by: 'viecganban-bot' }); await stays()
    queueDraft(); rec({ branch: 'claude/task-2' }); await stays()
    queueDraft(); rec({ normal: false }); const a = await stays(); expect(a.out).toContain('일반 작업으로 판정하지 않음')
  })
  it('불합격 1차: 대표 결정 대기(needs-lee) 이슈의 큐 초안은 전환하지 않는다(기록이 일반 작업이어도 현재 상태를 본다)', async () => {
    queueDraft(); rec(); st.issue9 = plainIssue({ labels: [{ name: 'ai-task' }, { name: 'needs-lee' }] })
    const a = await stays(); expect(a.out).toContain('needs-lee')
  })
  it('불합격 2차·4차(높음): needs-lee 이슈가 그룹에 통합돼 닫힌 뒤 — 통합 항목의 (대기: 대표)로 보류가 남는다', async () => {
    queueDraft(); st.prBody = 'Closes #41'; st.group.body = '- [ ] #9 고급 기능 (통합된 추가 지시) (대기: 대표)'
    const { itemKey } = await import('./work-group.mjs'); rec({ issue: 41, item: itemKey('#9 고급 기능 (통합된 추가 지시) (대기: 대표)') })
    const a = await stays(); expect(a.out).toContain('대기 중')
  })
  it('불합격 3차: PR을 만든 뒤 붙은 needs-lee — Ready 전환 전이면 초안 유지, 전환 뒤(병합 직전)면 자동 병합하지 않고 승인 대상', async () => {
    queueDraft(); rec(); st.issue9 = plainIssue({ labels: [{ name: 'needs-lee' }] }); await stays()
    queueDraft(); rec(); st.draft = false; st.issue9 = plainIssue({ labels: [{ name: 'needs-lee' }] })   // 이미 Ready가 된 뒤 붙음
    const a = await gate(); expect(merged(a.calls)).toBe(0); expect(a.out).toContain('needsLee=true')
  })
  it('불합격 3차: 실행 가능 항목 없이 시작된 그룹 작업(항목 기록 없음)·대기 항목·완료 항목·없는 항목은 전환하지 않는다', async () => {
    const { itemKey } = await import('./work-group.mjs')
    queueDraft(); rec({ issue: 41 }); st.group.body = '- [ ] 일반 항목'; let a = await stays(); expect(a.out).toContain('어느 항목인지 기록 없음')
    queueDraft(); rec({ issue: 41, item: KEY }); st.group.body = '- [ ] 일반 항목'; a = await stays(); expect(a.out).toContain('찾을 수 없음')
    queueDraft(); st.group.body = '- [ ] 고급 기능 (대기: 대표 결정)'; rec({ issue: 41, item: itemKey('고급 기능 (대기: 대표 결정)') }); await stays()
    queueDraft(); st.group.body = '- [ ] 일반 항목\n\n기반 구축 완료 전까지 모든 PR은 Draft.'; rec({ issue: 41, item: itemKey('일반 항목') }); a = await stays(); expect(a.out).toContain('Draft')   // 메신저 #65 모양
    queueDraft(); st.group.body = '- [ ] 일반 항목'; st.group41 = { labels: [{ name: 'work-group' }, { name: 'needs-lee' }] }; rec({ issue: 41, item: itemKey('일반 항목') }); await stays()
  })
  it('그룹의 일반 항목은 전환한다(같은 그룹의 다른 항목이 대표 대기여도)', async () => {
    const { itemKey } = await import('./work-group.mjs')
    queueDraft(); st.group.body = '- [ ] 일반 항목\n- [ ] 고급 기능 (대기: 대표 결정)'; rec({ issue: 41, item: itemKey('일반 항목') })
    const a = await gate(); expect(readied(a.calls)).toBe(1); expect(merged(a.calls)).toBe(1)
  })
  it('불합격 4차(중간): 그룹 라벨 없는 이슈의 체크리스트 대기 항목·제목/본문의 대표 대기 표시도 보류', async () => {
    queueDraft(); rec(); st.issue9 = plainIssue({ body: '- [ ] A\n- [ ] B (대기: 대표 결정)' }); await stays()
    queueDraft(); rec(); st.issue9 = plainIssue({ title: '새 기능 (대표 승인 대기)' }); await stays()
    queueDraft(); rec(); st.issue9 = plainIssue({ body: '방향은 대기 : 대표' }); await stays()
  })
  it('불합격 4차(중간): 본문 연결 줄을 빼거나 깨끗한 그룹으로 적어도 — 판정은 큐 기록의 이슈로 한다', async () => {
    queueDraft(); rec(); st.prBody = '작업 그룹: #41'; st.issue9 = plainIssue({ labels: [{ name: 'needs-lee' }] })
    await stays()
  })
  it('확인할 수 없으면 보류: 이슈 조회 실패·닫힌 이슈 / PR 자신의 needs-lee / Ready 전환 실패', async () => {
    queueDraft(); rec(); st.issue9 = null; let a = await stays(); expect(a.out).toContain('확인할 수 없음')
    queueDraft(); rec(); st.issue9 = plainIssue({ state: 'closed' }); await stays()
    queueDraft(); rec(); st.prLabels = [{ name: 'needs-lee' }]; await stays()
    queueDraft(); rec(); st.gql = false; a = await gate(); expect(merged(a.calls)).toBe(0); expect(a.out).toContain('Ready 전환 실패')
  })
  it('기준 2: 승인 대상 큐 초안은 Ready 전환 뒤 독립 검증부터 — 승인 없이 병합하지 않는다(기존 승인 기준 그대로)', async () => {
    queueDraft(); rec(); st.files = DOC
    const a = await gate(); expect(readied(a.calls)).toBe(1); expect(merged(a.calls)).toBe(0); expect(posted(a.calls, 'review-requested').length).toBe(1); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0)
  })
  it('필수 검사 실패·충돌·금지 패턴이면 전환하지 않는다', async () => {
    queueDraft(); rec(); st.mergeable = false; await stays()
    queueDraft(); rec(); st.files = [{ filename: '.github/workflows/x.yml', status: 'added', patch: '@@ -0,0 +1 @@\n+curl /env?decrypt=true' }]; await stays()
  })
})

describe('승인 게이트 실행: 자동 Ready 5차 검증 지적(사람의 초안 되돌림·표현이 다른 대표 대기)', () => {
  const PLAIN = [{ filename: 'src/x.ts', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' }]
  const rec = (issue = 9, item = '-') => st.comments.push({ id: st.nextId++, created_at: new Date().toISOString(), user: { login: 'claude[bot]' }, body: `<!-- queue-task -->\nissue: ${issue}\nitem: ${item}\nnormal: true\nbranch: claude/task-1\n\n설명` })
  const queueDraft = (o: Record<string, unknown> = {}) => { reset(); st.files = PLAIN; st.draft = true; st.author = 'claude[bot]'; st.prBody = 'Closes #9'; st.issue9 = { number: 9, state: 'open', title: '일반 작업', body: '설명', labels: [], ...o } }
  const stays = async () => { const a = await gate(); expect(a.calls.filter((c) => c.p === '/graphql').length).toBe(0); expect(a.calls.filter((c) => c.m === 'PUT').length).toBe(0); return a }
  it('게이트가 Ready로 바꾼 뒤 사람이 다시 초안으로 되돌리면 다시 바꾸지 않는다', async () => {
    queueDraft(); rec(); st.mergeFail = 'not mergeable'
    const a = await gate(); expect(a.calls.filter((c) => c.p === '/graphql').length).toBe(1); expect(st.draft).toBe(false)
    st.draft = true; st.mergeFail = ''   // 사람이 초안으로 되돌림
    await stays()
  })
  it('표현이 다른 대표 결정 대기(Lee·판단·Approve·보류)와 Draft 문장도 보류', async () => {
    for (const title of ['새 기능 (Lee 결정 대기)', '고급 기능 (대표 결정 후 진행)']) { queueDraft({ title }); rec(); await stays() }
    for (const body of ['대표님 결정이 필요합니다', '(대기: Lee)', '대표 판단 대기', '대표 Approve 대기', '보류 — 대표 결정 전까지 진행 금지']) { queueDraft({ body }); rec(); await stays() }
    const { itemKey } = await import('./work-group.mjs')
    for (const tail of ['모든 PR을 Draft로 둔다', '모든 PR은 초안(Draft)으로', 'PR은 전부 Draft', '대표 판단은 DB 구조 변경에 한한다']) { queueDraft(); st.group.body = `- [ ] 일반 항목\n\n${tail}`; rec(41, itemKey('일반 항목')); await stays() }
    queueDraft(); st.group.body = '- [ ] 고급 기능 (Lee 승인 대기)'; rec(41, itemKey('고급 기능 (Lee 승인 대기)')); await stays()
    queueDraft(); st.group.body = '- [ ] 같은 항목\n- [ ] 같은 항목 (대기: 대표)'; rec(41, itemKey('같은 항목')); await stays()
  })
})
