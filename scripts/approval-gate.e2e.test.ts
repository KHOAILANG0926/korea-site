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
const st = { sha: SHA1, comments: [] as { id: number; created_at: string; user: { login: string }; body: string }[], runs: [] as unknown[], group: { number: 41, body: '- [x] 완료', labels: [{ name: 'work-group' }] }, calls: [] as Call[], nextId: 100, files: [] as unknown[], reviews: [] as unknown[], jobs: [] as unknown[], mergeable: null as boolean | null, mergeFail: '', draft: false, author: 'viecganban-bot', prBody: '- 작업 그룹: #41', issue9: null as null | { number: number; body: string; labels: { name: string }[] } }
const DOC = [{ filename: 'CLAUDE.md', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' }]
const reset = () => { st.sha = SHA1; st.comments = []; st.runs = []; st.group.body = '- [x] 완료'; st.group.labels = [{ name: 'work-group' }]; st.calls = []; st.files = DOC; st.reviews = []; st.jobs = []; st.mergeable = null; st.mergeFail = ''; st.draft = false; st.author = 'viecganban-bot'; st.prBody = '- 작업 그룹: #41'; st.issue9 = null }

beforeAll(async () => {
  srv = createServer((req, res) => {
    let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => {
      const u = new URL(req.url ?? '/', 'http://x'); const p = u.pathname.replace('/repos/o/r', ''); const m = req.method ?? 'GET'; const b = raw ? JSON.parse(raw) : {}
      const send = (o: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
      if (m !== 'GET') st.calls.push({ m, p, b })
      if (m === 'GET' && p === '/pulls/7') return send({ number: 7, state: 'open', draft: st.draft, user: { login: st.author }, node_id: 'PR_7', head: { sha: st.sha }, labels: [], body: st.prBody, title: 't', mergeable: st.mergeable })
      if (m === 'GET' && p === '/pulls/7/files') return send(st.files)
      if (m === 'GET' && p === '/pulls/7/reviews') return send(st.reviews)
      if (m === 'PUT' && p === '/pulls/7/merge') return st.mergeFail ? send({ message: st.mergeFail }, 405) : send({ merged: true, sha: st.sha })
      if (m === 'GET' && p === '/pulls/7/comments') return send([])
      if (m === 'GET' && p.startsWith('/commits/')) return send({ check_runs: [{ name: 'checks', status: 'completed', conclusion: 'success' }, { name: 'deploy', status: 'completed', conclusion: 'success' }] })
      if (m === 'GET' && p === '/issues/7/comments') return send(st.comments)
      if (m === 'GET' && p.startsWith('/actions/workflows/claude-task.yml/runs')) return send({ workflow_runs: st.runs })
      if (m === 'GET' && /^\/actions\/runs\/\d+\/jobs$/.test(p)) return send({ jobs: st.jobs })
      if (m === 'POST' && p === '/graphql') { st.draft = false; return send({ data: { markPullRequestReadyForReview: { pullRequest: { isDraft: false } } } }) }
      if (m === 'GET' && p === '/issues/9' && st.issue9) return send(st.issue9)
      if (m === 'GET' && p === '/issues/41') return send({ number: 41, body: st.group.body, labels: st.group.labels })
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

describe('승인 게이트 실행: 작업 큐 초안 자동 Ready(대표 결정 대기는 보호)', () => {
  const PLAIN = [{ filename: 'src/x.ts', status: 'modified', patch: '@@ -1 +1 @@\n-a\n+b' }]
  const queueDraft = () => { reset(); st.files = PLAIN; st.draft = true; st.author = 'claude[bot]' }
  const readied = (calls: Call[]) => calls.filter((c) => c.p === '/graphql').length
  const merged = (calls: Call[]) => calls.filter((c) => c.m === 'PUT' && c.p === '/pulls/7/merge').length
  it('① 큐 초안 + 필수 검사 통과 + 보류 없음 → Ready 전환 뒤 같은 실행에서 자동 병합', async () => {
    queueDraft()
    const a = await gate()
    expect(readied(a.calls)).toBe(1); expect(merged(a.calls)).toBe(1); expect(posted(a.calls, 'approval-gate-readied').length).toBe(1); expect(posted(a.calls, 'Lee Approve 필요').length).toBe(0)
  })
  it('사람·개발 세션이 만든 초안은 건드리지 않는다', async () => {
    queueDraft(); st.author = 'viecganban-bot'
    const a = await gate(); expect(readied(a.calls)).toBe(0); expect(merged(a.calls)).toBe(0)
  })
  it('연결된 이슈가 없거나 조회에 실패하면 전환하지 않는다(확인 못 하면 보류)', async () => {
    queueDraft(); st.prBody = '설명만'
    let a = await gate(); expect(readied(a.calls)).toBe(0); expect(a.out).toContain('연결된 이슈·작업 그룹 없음')
    queueDraft(); st.prBody = 'Closes #9'
    a = await gate(); expect(readied(a.calls)).toBe(0); expect(a.out).toContain('조회 실패'); expect(merged(a.calls)).toBe(0)
  })
  it('대표 결정 대기: 연결 이슈·그룹의 needs-lee, 그룹의 (대기: 대표) 항목, 그룹 본문의 모든 PR은 Draft → 초안 유지', async () => {
    queueDraft(); st.group.labels = [{ name: 'work-group' }, { name: 'needs-lee' }]
    let a = await gate(); expect(readied(a.calls)).toBe(0); expect(merged(a.calls)).toBe(0); expect(a.out).toContain('needs-lee')
    queueDraft(); st.group.body = '- [ ] 고급 기능 (대기: 대표 결정)'
    a = await gate(); expect(readied(a.calls)).toBe(0); expect(a.out).toContain('대표 결정 대기 항목')
    queueDraft(); st.group.body = '- [ ] 일반 항목\n\n기반 구축 완료 전까지 모든 PR은 Draft.'
    a = await gate(); expect(readied(a.calls)).toBe(0); expect(merged(a.calls)).toBe(0)
    queueDraft(); st.prBody = 'Closes #9'; st.issue9 = { number: 9, body: '작업 그룹: #41', labels: [] }; st.group.body = '- [ ] x (대기: 대표)'   // 이슈가 가리키는 그룹까지 본다
    a = await gate(); expect(readied(a.calls)).toBe(0)
  })
  it('PR을 만든 뒤(Ready가 된 뒤) 연결 이슈에 needs-lee가 붙어도 자동 병합하지 않는다 — 승인 대상', async () => {
    reset(); st.files = PLAIN; st.author = 'claude[bot]'; st.group.labels = [{ name: 'work-group' }, { name: 'needs-lee' }]
    const a = await gate(); expect(merged(a.calls)).toBe(0); expect(a.out).toContain('needsLee=true')
  })
  it('승인 대상 큐 초안은 Ready 전환 뒤 독립 검증부터(승인 없이 병합하지 않음)', async () => {
    queueDraft(); st.files = DOC
    const a = await gate(); expect(readied(a.calls)).toBe(1); expect(merged(a.calls)).toBe(0); expect(posted(a.calls, 'review-requested').length).toBe(1)
  })
})
