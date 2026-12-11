import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { classify, decide, leeApprovedAt } from './approval-gate.mjs'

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
  it('③ 새 외부 주소', () => need([file('api/x.js', ["await fetch('https://evil.example.io/x')"])], 3))
  it('④ CLAUDE.md·결정 문서', () => { need([file('CLAUDE.md', ['규칙'])], 4); need([file('docs/decisions/ko/0009.md', ['안'])], 4) })
  it('④ 승인 판정 장치 자신', () => need([file('scripts/approval-gate.mjs', ['x'])], 4))
  it('⑤ 새 서버 함수가 쓰기를 함', () => need([file('api/new.js', ["await fetch(u, { method: 'POST' })"], [], 'added')], 5))
  it('⑤ 이미 쓰기가 있는 파일에 다른 쓰기 추가(확대)', () => need([file('api/old.js', ['await sb.from("other").insert(x)'])], 5, ctx({ 'api/old.js': 'await sb.from("t").insert(x)' })))
  it('needs-lee 라벨', () => { const d = run([file('docs/INGEST.md', ['a'])], { labels: ['needs-lee'] }); expect(d.mergeable).toBe(false) })
  it('Lee가 현재 커밋을 승인하면 병합 가능', () => { const d = decide({ files: [file('CLAUDE.md', ['a'])], checks: green, approvedAtHead: true, ctx: ctx() }); expect(d.state).toBe('success'); expect(d.mergeable).toBe(true) })
})

describe('승인 요청은 필수 검사 통과 뒤에만', () => {
  const need = [file('CLAUDE.md', ['a'])]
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
