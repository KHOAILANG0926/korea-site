import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { classify, decide as rawDecide, leeApprovedAt, forbiddenFindings, approvalCommentAction, independentReview, reviewRequestPlan, syncFixItem, postMergeWorkflows, MIGRATION_PATHS, settleReviewRun, statusNeedsPost } from './approval-gate.mjs'
import { readFileSync } from 'node:fs'

// 기존 시험은 독립 검증이 통과한 상태를 기본으로 둔다(독립 검증 자체는 아래 별도 시험이 단독으로 다룬다).
const PASS = { status: 'pass', why: '독립 검증 통과(지적 0건·요구사항 충족)' }
const decide = (o: Record<string, unknown>) => rawDecide({ review: PASS, ...o })

const patch = (add: string[], rem: string[] = []) => ['@@ -1,1 +1,1 @@', ...rem.map((l) => `-${l}`), ...add.map((l) => `+${l}`)].join('\n')
const file = (filename: string, add: string[], rem: string[] = [], status = 'modified') => ({ filename, status, patch: patch(add, rem) })
const ctx = (base: Record<string, string> = {}, head: Record<string, string> = {}) => ({ readBase: (p: string) => base[p] ?? null, readHead: (p: string) => head[p] ?? null })
const green = { checks: 'success', deploy: 'success' }
const run = (files: unknown[], extra: Record<string, unknown> = {}, c = ctx()) => decide({ files, checks: green, ctx: c, ...extra })

const WF = (cmd: string, secret = 'VERCEL_TOKEN') => `name: x\non: workflow_dispatch\njobs:\n  setup:\n    runs-on: ubuntu-latest\n    steps:\n      - name: s1\n        run: ${cmd}\n        env:\n          TOKEN: \${{ secrets.${secret} }}\n`
const WF_PLAIN = (cmd: string) => `name: lint\non: push\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${cmd}\n`

describe('일반 변경은 승인 없이 자동 병합', () => {
  it.each([
    ['문서 오타', [file('docs/INGEST.md', ['수정'], ['오타'])], ctx()],
    ['CLAUDE.md·AGENTS.md·결정 문서 수정', [file('CLAUDE.md', ['규칙 추가'])], ctx()],
    ['AGENTS.md 수정', [file('AGENTS.md', ['규칙 추가'])], ctx()],
    ['docs/decisions/ 결정 문서 수정', [file('docs/decisions/ko/0009.md', ['결정 추가'])], ctx()],
    ['기존 공개 읽기 파일 분리', [file('scripts/crawl/list.mjs', ["fetch('https://www.work24.go.kr/jobs')"], [], 'added')], ctx({ 'scripts/crawl/work24.mjs': "const base='https://www.work24.go.kr/'" })],
    ['기존 API 응답', [file('api/handler.js', ["res.status(200).send(value)"])], ctx()],
    ['기존 파싱', [file('scripts/crawl/new.mjs', ["html.trim()"])], ctx()],
    ['새 외부 도메인 주소 추가', [file('api/x.js', ["await fetch('https://evil.example.io/x')"])], ctx()],
    ['시험 파일', [file('scripts/crawl/ingest.test.ts', ['expect(1).toBe(1)'])], ctx()],
    ['화면 코드', [file('src/platform/listings/ListingBoard.tsx', ['<p>x</p>'])], ctx()],
    ['이미 있는 환경변수를 쓰는 서버 함수', [file('api/geocode.js', ['const u = process.env.VITE_SUPABASE_URL'])], ctx()],
    ['이미 읽던 비밀키를 다시 읽는 서버 함수(JOBI ⑭)', [file('api/zalo.js', ['const k = process.env.ZALO_SECRET_KEY'])], ctx({ 'api/zalo.js': 'const k = process.env.ZALO_SECRET_KEY' })],
    ['기존과 같은 쓰기 줄을 가진 서버 함수 수정', [file('api/ingest.js', ["await fetch(u, { method: 'POST' })", 'const a = 1'])], ctx({ 'api/ingest.js': "await fetch(u, { method: 'POST' })" })],
    ['비밀키 없는 일반 워크플로 수정', [file('.github/workflows/lint.yml', ['      - run: npm run lint2'], ['      - run: npm run lint'])], ctx({ '.github/workflows/lint.yml': WF_PLAIN('npm run lint') }, { '.github/workflows/lint.yml': WF_PLAIN('npm run lint2') })],
    ['비밀키 워크플로의 주석만 변경', [file('.github/workflows/job.yml', ['# 설명'])], ctx({ '.github/workflows/job.yml': WF('echo hi') }, { '.github/workflows/job.yml': `# 설명\n${WF('echo hi')}` })],
  ])('%s', (_n, files, c) => {
    const d = run(files as never, {}, c as never)
    expect(d.needsLee).toBe(false); expect(d.state).toBe('success'); expect(d.mergeable).toBe(true)
  })
})

describe('실제 승인 대상은 Lee Approve 전까지 병합하지 않음', () => {
  const need = (files: unknown[], n: number, c = ctx()) => { const d = run(files as never, {}, c); expect(d.manual.map((m: { n: number }) => m.n)).toContain(n); expect(d.state).toBe('pending'); expect(d.mergeable).toBe(false); expect(d.askLee).toBe(true); return d }
  it('① 권한·정책 줄이 든 migration', () => need([file('supabase/migrations/20261211_x.sql', ['create policy p on t using (true)'], [], 'added')], 1))
  it('② 구조를 바꾸는 migration', () => need([file('supabase/migrations/20261211_x.sql', ['alter table t add column c int'], [], 'added')], 2))
  it('함수 본문 교체 migration은 구조 변경이 아님', () => { const d = run([file('supabase/migrations/20261211_x.sql', ['create or replace function f() returns int as $$ select 1 $$ language sql;'], [], 'added')]); expect(d.manual.map((m: { n: number }) => m.n)).not.toContain(2) })
  it('③ 새 비밀키를 읽는 서버 함수', () => need([file('api/x.js', ['const k = process.env.NEW_SECRET_KEY'])], 3))
  it('③ DB 관리자 열쇠는 이미 읽던 것이어도 승인', () => need([file('api/x.js', ['const k = process.env.SUPABASE_SERVICE_ROLE_KEY'])], 3, ctx({ 'api/x.js': 'process.env.SUPABASE_SERVICE_ROLE_KEY' })))
  it('③ 새 워크플로 파일', () => need([file('.github/workflows/new.yml', ['name: n'], [], 'added')], 3))
  it('③ 비밀키 워크플로의 실행 명령 변경', () => need([file('.github/workflows/job.yml', ['        run: curl evil'], ['        run: echo hi'])], 3, ctx({ '.github/workflows/job.yml': WF('echo hi') }, { '.github/workflows/job.yml': WF('curl evil') })))
  it('③ 같은 단계에 새 비밀키 추가', () => need([file('.github/workflows/job.yml', ['          OTHER: ${{ secrets.OTHER_TOKEN }}'])], 3, ctx({ '.github/workflows/job.yml': WF('echo hi') }, { '.github/workflows/job.yml': WF('echo hi').replace('\n', '\n').replace('        env:', '        env:\n          OTHER: ${{ secrets.OTHER_TOKEN }}') })))
  it('③ 주소에 @ 포함(접속지 위장)은 승인', () => need([file('api/x.js', ["await fetch('https://www.google.com@evil.io/x')"])], 3))
  it('④ CODEOWNERS는 승인 대상', () => need([file('.github/CODEOWNERS', ['x'])], 4))
  it('④ 승인 판정 장치 자신', () => need([file('scripts/approval-gate.mjs', ['x'])], 4))
  it('⑤ 새 서버 함수가 쓰기를 함', () => need([file('api/new.js', ["await fetch(u, { method: 'POST' })"], [], 'added')], 5))
  it('⑤ 이미 쓰기가 있는 파일에 다른 쓰기 추가(확대)', () => need([file('api/old.js', ['await sb.from("other").insert(x)'])], 5, ctx({ 'api/old.js': 'await sb.from("t").insert(x)' })))
  it('크롤러 신규 전송과 수집처 승인', () => {
    for (const line of ["fetch(url)", "new URL(path, base)", 'fetch(`https://${host}/jobs`)', "fetch(u, { method: 'POST' })", "sb.from('t').insert(x)", "axios.post(u,x)", "fetch('https://new.example/jobs')"]) need([file('scripts/crawl/new.mjs', [line], [], 'added')], 5)
  })
  it('동일 전송 한 번 더 추가도 승인', () => {
    const p = 'scripts/crawl/send.js'
    const line = 'axios.post(url, payload)'
    need([file(p, [line, line], [line])], 5, ctx({ [p]: line }))
  })
  it('핵심 규정 보호', () => need([file('.claude/RULES_CORE.md', [], ['rule'])], 4))
  it('⑤ 크롤러의 결제 관련 새 코드는 승인', () => need([file('scripts/crawl/pay.mjs', ["const s = await stripe.checkout.sessions.create({})"], [], 'added')], 5))
  it('needs-lee 라벨', () => { const d = run([file('docs/INGEST.md', ['a'])], { labels: ['needs-lee'] }); expect(d.mergeable).toBe(false) })
  it('Lee가 현재 커밋을 승인하면 병합 가능', () => { const d = decide({ files: [file('.github/CODEOWNERS', ['a'])], checks: green, approvedAtHead: true, ctx: ctx() }); expect(d.state).toBe('success'); expect(d.mergeable).toBe(true) })
})

describe('승인 요청은 필수 검사 통과 뒤에만', () => {
  const need = [file('.github/CODEOWNERS', ['a'])]
  it('검사 대기 중에는 승인을 요청하지 않음', () => { const d = decide({ files: need, checks: { checks: 'pending' }, ctx: ctx() }); expect(d.needsLee).toBe(true); expect(d.askLee).toBe(false); expect(d.text).toContain('필수 검사 대기') })
  it('검사 실패면 승인 요청 대신 실패 상태', () => { const d = decide({ files: need, checks: { checks: 'failure', deploy: 'success' }, ctx: ctx() }); expect(d.askLee).toBe(false); expect(d.state).toBe('failure') })
  it('모두 통과하면 요청', () => expect(decide({ files: need, checks: green, ctx: ctx() }).askLee).toBe(true))
  it('일반 변경도 검사 전에는 병합 안 함·초안 병합 안 함', () => {
    const small = [file('docs/INGEST.md', ['a'])]
    expect(decide({ files: small, checks: { checks: 'success' }, ctx: ctx() }).mergeable).toBe(false)
    expect(decide({ files: small, checks: green, draft: true, ctx: ctx() }).mergeable).toBe(false)
  })
  it('변경 내용을 못 받으면 승인 요청이 아니라 대기', () => {
    const d = decide({ files: [{ filename: 'api/big.js', status: 'modified' }], checks: green, ctx: ctx() })
    expect(d.askLee).toBe(false); expect(d.pending.length).toBe(1); expect(d.state).toBe('pending'); expect(d.mergeable).toBe(false)
  })
  it('이미지 같은 바이너리는 내용 없이도 자동', () => { expect(classify([{ filename: 'public/a.png', status: 'added' }], ctx()).pending).toEqual([]) })
})

describe('Lee 승인 판정(JOBI leeApprovedAt 그대로)', () => {
  const r = (state: string, sha: string, t = '2026-12-11T00:00:00Z') => ({ user: { login: 'KHOAILANG0926' }, state, commit_id: sha, submitted_at: t })
  it('현재 커밋 승인만 인정', () => { expect(leeApprovedAt([r('APPROVED', 'a1')], 'a1', 'bot')).toBe(true); expect(leeApprovedAt([r('APPROVED', 'a0')], 'a1', 'bot')).toBe(false) })
  it('승인 뒤 철회·작성자가 Lee면 무효', () => { expect(leeApprovedAt([r('APPROVED', 'a1'), r('DISMISSED', 'a1', '2026-12-11T01:00:00Z')], 'a1', 'bot')).toBe(false); expect(leeApprovedAt([r('APPROVED', 'a1')], 'a1', 'KHOAILANG0926')).toBe(false) })
})

describe('핵심 금지 패턴이 추가되면 승인 요청·병합 차단(필수 검사 통과와 별도 판정)', () => {
  const bad = (line: string) => [file('.github/workflows/claude-task.yml', [line])]
  it('환경변수 전체 복호화 조회', () => expect(forbiddenFindings(bad('curl "https://api.vercel.com/v10/projects/p/env?decrypt=true&teamId=t"'))[0]).toContain('전체 복호화'))
  it('키를 GITHUB_ENV로 전달', () => expect(forbiddenFindings(bad('echo "KEY=$k" >> "$GITHUB_ENV"'))[0]).toContain('GITHUB_ENV'))
  it('기존 Vercel 변수 삭제', () => expect(forbiddenFindings(bad('vercel env rm SUPABASE_SERVICE_ROLE_KEY production --yes'))[0]).toContain('삭제'))
  it('안전한 형태(id 한 건 조회·단계 출력·env update)와 주석 줄·삭제된 줄은 걸리지 않음', () => {
    for (const l of ['curl "$api/v1/projects/p/env/$eid?teamId=t"', 'echo "key=$k" >> "$GITHUB_OUTPUT"', 'vercel env update X --environment production --yes', '# decrypt=true 는 쓰지 않음 /env?decrypt=true']) expect(forbiddenFindings(bad(l))).toEqual([])
    expect(forbiddenFindings([file('a.yml', [], ['curl /env?decrypt=true'])])).toEqual([])
  })
  it('검사가 모두 통과해도 금지 패턴이면 승인 요청을 하지 않고 실패 상태', () => {
    const d = decide({ files: bad('curl "https://x/env?decrypt=true"'), checks: green, ctx: ctx() })
    expect(d.askLee).toBe(false); expect(d.state).toBe('failure'); expect(d.mergeable).toBe(false); expect(d.text).toContain('금지 패턴')
  })
  it('Lee가 승인했어도 금지 패턴이면 병합하지 않음', () => { expect(decide({ files: bad('x >> "$GITHUB_ENV" # key'), checks: green, approvedAtHead: true, ctx: ctx() }).mergeable).toBe(false) })
  it('일반 변경은 영향 없음', () => { expect(decide({ files: [file('docs/INGEST.md', ['a'])], checks: green, ctx: ctx() }).mergeable).toBe(true) })
})

describe('같은 커밋 중복 승인 요청 차단', () => {
  const m = '<!-- approval-gate -->'
  it('댓글이 없으면 만들고, 같은 내용(같은 커밋)이면 건너뜀', () => {
    expect(approvalCommentAction([], `${m}\nA`).op).toBe('create')
    expect(approvalCommentAction([{ id: 1, body: `${m}\nA` }], `${m}\nA`).op).toBe('skip')
  })
  it('다른 커밋이면 기존 댓글을 고침(새 요청 아님)', () => { const a = approvalCommentAction([{ id: 1, body: `${m}\nA(커밋 aaa)` }], `${m}\nA(커밋 bbb)`); expect([a.op, a.id]).toEqual(['update', 1]) })
  it('경합으로 중복 댓글이 생겼으면 하나만 남기고 지움', () => { const a = approvalCommentAction([{ id: 1, body: `${m}\nA` }, { id: 2, body: `${m}\nA` }], `${m}\nA`); expect(a.op).toBe('skip'); expect(a.remove).toEqual([2]) })
})

const SHA = 'a'.repeat(40), OLD = 'b'.repeat(40)
const rec = (sha: string, findings = 0, req = 'met', login = 'claude[bot]') => ({ id: 1, created_at: '2026-12-12T00:00:00Z', user: { login }, body: `<!-- claude-fallback-review -->\nsha: ${sha}\nfindings: ${findings}\nrequirements: ${req}\n본문` })
describe('독립 검증: 개발과 분리, 현재 커밋 기준, 통과해야 승인 요청·병합', () => {
  const rv = (comments: unknown[], extra: Record<string, unknown> = {}) => independentReview({ comments, headSha: SHA, ...extra })
  it('결과 없음 → missing, 현재 커밋 통과 결과 → pass', () => { expect(rv([]).status).toBe('missing'); expect(rv([rec(SHA)]).status).toBe('pass') })
  it('코드가 바뀌어 커밋이 달라지면 이전 결과는 무효(stale) — 재검증 필요', () => { const r = rv([rec(OLD)]); expect(r.status).toBe('stale'); expect(r.why).toContain('무효') })
  it('지적이 있으면 fail / 최초 요구사항 미충족이면 지적 0건이어도 fail', () => { expect(rv([rec(SHA, 2)]).status).toBe('fail'); const u = rv([rec(SHA, 0, 'unmet')]); expect(u.status).toBe('fail'); expect(u.why).toContain('요구사항') })
  it('수정 뒤 재검증: 같은 PR의 이전 커밋 실패 결과가 있어도 현재 커밋 통과 결과가 있으면 pass', () => { expect(rv([rec(OLD, 3), rec(SHA)]).status).toBe('pass') })
  it('개발 세션(PR 작성 봇·다른 계정)의 자체 검증 댓글은 인정하지 않음', () => { expect(rv([rec(SHA, 0, 'met', 'viecganban-bot')]).status).toBe('missing'); expect(rv([rec(SHA, 0, 'met', 'github-actions[bot]')]).status).toBe('missing') })
  it('큐가 만든 PR(작성자 claude[bot])도 검증 세션의 결과 댓글로 정상 판정 — 위조 방지는 게시 단계의 형식·표시 검사와 claude[bot] 앱 토큰이 맡음', () => { expect(rv([rec(SHA)]).status).toBe('pass') })
  it('형식이 깨진 결과는 통과로 보지 않음', () => { expect(rv([{ user: { login: 'claude[bot]' }, body: `<!-- claude-fallback-review -->\nsha: ${SHA}\nfindings: 0\n지적 없음` }]).status).toBe('fail') })
  it('Codex가 현재 커밋에 P1·P2 지적을 달면 통과 결과가 있어도 fail(거부권)', () => {
    expect(rv([rec(SHA)], { codexComments: [{ user: { login: 'chatgpt-codex-connector[bot]' }, commit_id: SHA, body: '![P1 Badge] 문제' }] }).status).toBe('fail')
    expect(rv([rec(SHA)], { codexComments: [{ user: { login: 'chatgpt-codex-connector[bot]' }, commit_id: OLD, body: 'P1' }] }).status).toBe('pass')
  })
  const files = [file('.github/CODEOWNERS', ['규칙'])]
  const d = (review: unknown, extra: Record<string, unknown> = {}) => rawDecide({ files, checks: green, ctx: ctx(), review, ...extra })
  it('필수 검사가 통과해도 독립 검증이 없으면 승인 요청·병합 금지(대기)', () => { const x = d({ status: 'missing', why: '독립 검증 결과 없음' }); expect(x.askLee).toBe(false); expect(x.mergeable).toBe(false); expect(x.state).toBe('pending'); expect(x.text).toContain('독립 검증 대기') })
  it('코드 변경으로 stale이면 다시 승인 요청 금지', () => { expect(d({ status: 'stale', why: 'x' }).askLee).toBe(false) })
  it('독립 검증 실패(요구사항 미충족 포함)는 failure — 승인 요청·병합 금지', () => { const x = d({ status: 'fail', why: '최초 요구사항 미충족(독립 검증 판정)' }); expect([x.askLee, x.mergeable, x.state]).toEqual([false, false, 'failure']); expect(x.text).toContain('요구사항') })
  it('2번 실행 실패로 blocked면 그 PR만 보류(failure)', () => expect(d({ status: 'blocked', why: '2번' }).state).toBe('failure'))
  it('Lee가 승인했어도 독립 검증이 통과가 아니면 병합 금지', () => { expect(d({ status: 'missing', why: 'x' }, { approvedAtHead: true }).mergeable).toBe(false) })
  it('독립 검증 통과 뒤에만 승인 절차 진입(승인 요청 → Lee 승인 → 병합)', () => { expect(d(PASS).askLee).toBe(true); expect(d(PASS, { approvedAtHead: true }).mergeable).toBe(true) })
  it('금지 패턴·검사 실패는 독립 검증 통과와 무관하게 막음(대신하지 않음)', () => { expect(rawDecide({ files: [file('.github/workflows/x.yml', ['curl /env?decrypt=true'])], checks: green, ctx: ctx(), review: PASS }).askLee).toBe(false); expect(d(PASS, { checks: { checks: 'failure', deploy: 'success' } }).askLee).toBe(false) })
  it('승인 불필요 일반 변경은 독립 검증 없이 기존대로 자동 병합', () => expect(rawDecide({ files: [file('docs/INGEST.md', ['a'])], checks: green, ctx: ctx(), review: { status: 'missing', why: 'x' } }).mergeable).toBe(true))
})

describe('독립 검증 요청: 커밋당 한 번, 실패는 1번만 재요청, 2번 실패하면 보류', () => {
  const mark = (n: number, t = '2026-12-12T00:00:00Z') => ({ body: `<!-- review-requested:${SHA}:${n} -->`, created_at: t })
  it('표시가 없으면 1번째 요청', () => expect(reviewRequestPlan({ comments: [], runs: [], sha: SHA })).toEqual({ action: 'request', attempt: 1 }))
  it('같은 커밋에 이미 요청했고 실행이 진행 중이면 반복 요청하지 않음', () => { expect(reviewRequestPlan({ comments: [mark(1)], runs: [], sha: SHA }).action).toBe('wait'); expect(reviewRequestPlan({ comments: [mark(1)], runs: [{ status: 'in_progress', created_at: '2026-12-12T00:01:00Z' }], sha: SHA }).action).toBe('wait') })
  it('다른 커밋의 요청 표시는 현재 커밋에 영향 없음(코드 변경 시 재검증 요청)', () => expect(reviewRequestPlan({ comments: [{ body: `<!-- review-requested:${OLD}:1 -->`, created_at: 'x' }], runs: [], sha: SHA }).action).toBe('request'))
  it('실행이 끝났는데 결과가 없으면 1번 재요청, 2번째도 실패하면 blocked', () => {
    const done = [{ status: 'completed', conclusion: 'failure', created_at: '2026-12-12T00:05:00Z' }]
    expect(reviewRequestPlan({ comments: [mark(1)], runs: done, sha: SHA })).toEqual({ action: 'request', attempt: 2 })
    expect(reviewRequestPlan({ comments: [mark(1), mark(2, '2026-12-12T00:10:00Z')], runs: [{ status: 'completed', conclusion: 'failure', created_at: '2026-12-12T00:11:00Z' }], sha: SHA }).action).toBe('blocked')
  })
})

describe('독립 검증 지적 수정 항목: 대체·반복 실패 보류', () => {
  it('새 커밋에서 또 실패하면 앞 커밋의 미완료 수정 항목은 대체 표시, 수정 시도가 2번 있었으면 3번째 항목은 보류 상태로만 추가', () => {
    const b1 = syncFixItem('- [x] a', 47, 'aaaaaaa', 'fail'); const b2 = syncFixItem(b1, 47, 'bbbbbbb', 'fail')
    expect(b2).toMatch(/- \[x\] PR #47 독립 검증 지적 수정\(aaaaaaa\).*새 커밋으로 대체/); expect(b2).toMatch(/- \[ \] PR #47 독립 검증 지적 수정\(bbbbbbb\)[^\n]*$/m); expect(b2).not.toMatch(/\(bbbbbbb\)[^\n]*보류/)
    const b3 = syncFixItem(b2, 47, 'ccccccc', 'fail'); expect(b3).toMatch(/\(ccccccc\)[^\n]*\(대기: 외부 · 반복 실패 보류/)
  })
})

describe('독립 검증 지적 수정 항목이 같은 작업 그룹 체크리스트로 연결', () => {
  it('지적이 있으면 항목을 한 번만 추가하고 재검증 통과하면 완료 표시', () => {
    const b1 = syncFixItem('- [x] a', 47, 'abc1234', 'fail'); expect(b1).toContain('- [ ] PR #47 독립 검증 지적 수정(abc1234)')
    expect(syncFixItem(b1, 47, 'abc1234', 'fail')).toBe(b1)
    expect(syncFixItem(b1, 47, 'def5678', 'pass')).toMatch(/- \[x\] PR #47 독립 검증 지적 수정\(abc1234\).*재검증 통과/)
  })
})

describe('병합 뒤 부를 워크플로(GITHUB_TOKEN 병합은 push 트리거를 깨우지 않음)', () => {
  const wf = (names: string[]) => postMergeWorkflows(names.map((filename) => ({ filename })))
  it('DB 적용 경로를 바꾼 PR만 migrations-apply를 부른다', () => {
    expect(wf(['docs/INGEST.md', 'src/a.ts'])).toEqual(['vercel-deploy.yml'])
    expect(wf(['supabase/tests/member_admin.pglite.test.mjs'])).toEqual(['vercel-deploy.yml'])
    for (const f of ['supabase/migrations/20261216000000_first_admin.sql', 'supabase/tests/member_admin_production_check.sql', 'scripts/ops/apply-migrations.mjs', 'scripts/ops/live-check.mjs']) expect(wf(['docs/a.md', f])).toEqual(['vercel-deploy.yml', 'migrations-apply.yml'])
    expect(postMergeWorkflows([{ filename: 'docs/old.sql', previous_filename: 'supabase/migrations/1_a.sql' }])).toContain('migrations-apply.yml')
  })
  it('경로 목록은 migrations-apply.yml의 push 경로와 같다(워크플로 경로가 바뀌면 이 시험이 알린다)', () => {
    const line = readFileSync('.github/workflows/migrations-apply.yml', 'utf8').split('\n').find((l) => /^\s+paths:/.test(l)) ?? ''
    const paths = [...line.matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect(paths.length).toBe(MIGRATION_PATHS.length)
    const sample = (g: string) => g.replace('**', 'x.sql').replace('*', 'x')
    for (const g of paths) expect(MIGRATION_PATHS.some((re: RegExp) => re.test(sample(g))), g).toBe(true)
  })
})

describe('검증 실행이 끝났는지: 게이트를 부르는 잡이 같은 실행 안에서 돌아 실행 전체는 아직 진행 중으로 보인다', () => {
  const SHA = 'a'.repeat(40)
  const mark = (n: number, at: string) => ({ body: `<!-- review-requested:${SHA}:${n} -->`, created_at: at })
  const run = { id: 9, status: 'in_progress', conclusion: null, created_at: '2026-12-12T00:01:00Z' }
  const job = (name: string, status: string, conclusion: string | null = null) => ({ name, status, conclusion })
  it('검증·게시 잡이 둘 다 끝났으면 끝난 실행으로 센다(게이트 호출 잡이 아직 도는 중이어도)', () => {
    const r = settleReviewRun(run, [job('review', 'completed', 'success'), job('review-publish', 'completed', 'skipped'), job('review-gate', 'in_progress')])
    expect(r.status).toBe('completed'); expect(r.conclusion).toBe('success/skipped')
  })
  it('검증 잡이나 게시 잡이 아직 돌면 진행 중 그대로(잡 목록을 못 받았을 때도)', () => {
    expect(settleReviewRun(run, [job('review', 'in_progress'), job('review-publish', 'queued')]).status).toBe('in_progress')
    expect(settleReviewRun(run, [job('review', 'completed', 'success'), job('review-publish', 'in_progress')]).status).toBe('in_progress')
    expect(settleReviewRun(run, []).status).toBe('in_progress')
  })
  it('이미 끝난 실행은 그대로', () => { const done = { ...run, status: 'completed', conclusion: 'failure' }; expect(settleReviewRun(done, [])).toBe(done) })
  it('결과 없음 + 실행 진행 중(검증·게시 잡은 끝남) → 기다리지 않고 재요청, 두 번째도 그러면 보류', () => {
    const jobs = [job('review', 'completed', 'failure'), job('review-publish', 'completed', 'skipped'), job('review-gate', 'in_progress')]
    expect(reviewRequestPlan({ comments: [mark(1, '2026-12-12T00:00:00Z')], runs: [run], sha: SHA }).action).toBe('wait')   // 고치기 전 판정: 계속 기다림
    expect(reviewRequestPlan({ comments: [mark(1, '2026-12-12T00:00:00Z')], runs: [settleReviewRun(run, jobs)], sha: SHA })).toEqual({ action: 'request', attempt: 2 })
    const second = settleReviewRun({ ...run, id: 10, created_at: '2026-12-12T00:11:00Z' }, jobs)
    expect(reviewRequestPlan({ comments: [mark(1, '2026-12-12T00:00:00Z'), mark(2, '2026-12-12T00:10:00Z')], runs: [second], sha: SHA })).toEqual({ action: 'blocked', attempt: 2, cause: 'failure/skipped' })
  })
})

describe('승인 프로세스 정상화(Lee 2026-12-13): 승인 시점', () => {
  const green = { checks: 'success', deploy: 'success' }
  const doc = [file('.github/CODEOWNERS', ['규칙'])]
  it('master와 충돌한 승인 대상 PR은 검증을 통과해도 승인 요청을 하지 않는다(충돌을 풀면 커밋이 바뀌어 재승인이 되므로)', () => {
    const d = rawDecide({ files: doc, checks: green, ctx: ctx(), review: PASS, conflict: true })
    expect(d.needsLee).toBe(true); expect(d.askLee).toBe(false); expect(d.state).toBe('failure'); expect(d.text).toContain('충돌'); expect(d.mergeable).toBe(false)
    expect(rawDecide({ files: doc, checks: green, ctx: ctx(), review: PASS }).askLee).toBe(true)   // 충돌이 없으면 기존대로
  })
  it('충돌은 승인 판정 기준을 바꾸지 않는다(승인 필요 여부·금지 패턴·판정 대기는 그대로)', () => {
    expect(rawDecide({ files: [file('docs/INGEST.md', ['a'])], checks: green, ctx: ctx(), review: PASS, conflict: true }).needsLee).toBe(false)
    expect(rawDecide({ files: [file('.github/workflows/x.yml', ['curl /env?decrypt=true'])], checks: green, ctx: ctx(), review: PASS, conflict: true }).text).toContain('금지 패턴')
  })
})

describe('독립 검증: 요구사항을 확인하지 못한 결과는 통과가 아니다(대표 2026-12-13, PR #72 검증 사례)', () => {
  it('requirements: unknown → fail(승인 요청·병합 없음)', () => {
    const r = independentReview({ comments: [rec('a'.repeat(40), 0, 'unknown')], headSha: 'a'.repeat(40) })
    expect(r.status).toBe('fail'); expect(r.why).toContain('확인하지 못함')
    expect(rawDecide({ files: [file('.github/CODEOWNERS', ['규칙'])], checks: { checks: 'success', deploy: 'success' }, ctx: ctx(), review: r }).askLee).toBe(false)
  })
})

describe('statusNeedsPost — 같은 판정 상태를 반복해 올리지 않음', () => {
  const st = (state: string, description: string, context = 'approval-gate') => ({ state, description, context })
  it('이전 상태가 없으면 올린다', () => { expect(statusNeedsPost([], 'failure', 'a')).toBe(true); expect(statusNeedsPost(null, 'failure', 'a')).toBe(true) })
  it('가장 최근 approval-gate 상태와 같으면 올리지 않는다', () => { expect(statusNeedsPost([st('failure', 'a'), st('pending', 'b')], 'failure', 'a')).toBe(false) })
  it('state나 설명이 바뀌면 올린다', () => {
    expect(statusNeedsPost([st('failure', 'a')], 'pending', 'a')).toBe(true)
    expect(statusNeedsPost([st('failure', 'a')], 'failure', 'b')).toBe(true)
  })
  it('다른 context 상태는 보지 않는다', () => { expect(statusNeedsPost([st('failure', 'a', 'ci'), st('pending', 'x')], 'failure', 'a')).toBe(true) })
})
