import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { classify, decide } from './approval-gate.mjs'

const patch = (add: string[], rem: string[] = []) => ['@@ -1,1 +1,1 @@', ...rem.map((l) => `-${l}`), ...add.map((l) => `+${l}`)].join('\n')
const file = (filename: string, add: string[], rem: string[] = [], status = 'modified') => ({ filename, status, patch: patch(add, rem) })
const ctx = (base: Record<string, string> = {}, known: string[] = ['VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) => ({ readBase: (p: string) => base[p] ?? null, baseHas: (t: string) => known.includes(t) })
const ok = { ci: 'success' } as Record<string, string>
const green = { checks: 'success', deploy: 'success' }
const run = (files: unknown[], extra: Record<string, unknown> = {}, c = ctx()) => decide({ files, checks: green, ctx: c, ...extra })

describe('일반 변경은 승인 없이 자동 병합', () => {
  it.each([
    ['문서 오타', [file('docs/INGEST.md', ['수정'], ['오타'])]],
    ['시험 파일', [file('scripts/crawl/ingest.test.ts', ['expect(1).toBe(1)'])]],
    ['화면 코드', [file('src/platform/listings/ListingBoard.tsx', ['<p>x</p>'])]],
    ['이미 있는 환경변수를 쓰는 서버 함수', [file('api/geocode.js', ['const u = process.env.VITE_SUPABASE_URL'], [], 'modified')]],
    ['이미 쓰기를 하던 서버 함수 수정', [file('api/ingest.js', ["await fetch(u, { method: 'POST' })"])]],
    ['권한 올리지 않는 일반 워크플로 수정', [file('.github/workflows/ci.yml', ['      - run: npm run lint'])]],
    ['주석만 바뀐 비밀값 워크플로', [file('.github/workflows/vercel-deploy.yml', ['# 설명'])]],
  ])('%s', (_n, files) => {
    const base = { 'api/ingest.js': "fetch(u, { method: 'POST' })", '.github/workflows/vercel-deploy.yml': 'VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}' }
    const d = run(files as never, {}, ctx(base))
    expect(d.needsLee).toBe(false); expect(d.state).toBe('success'); expect(d.mergeable).toBe(true)
  })
})

describe('실제 승인 대상은 Lee Approve 전까지 병합하지 않음', () => {
  const need = (files: unknown[], n: number, c = ctx()) => { const d = run(files as never, {}, c); expect(d.manual.map((m: { n: number }) => m.n)).toContain(n); expect(d.state).toBe('pending'); expect(d.mergeable).toBe(false); return d }
  it('① 권한·정책 줄이 든 migration은 ①②', () => { const d = need([file('supabase/migrations/20261211_x.sql', ['create policy p on t using (is_admin())'], [], 'added')], 1); expect(d.manual.map((m: { n: number }) => m.n)).toContain(2) })
  it('② migration', () => need([file('supabase/migrations/20261211_x.sql', ['alter table t add column c int'], [], 'added')], 2))
  it('③ 새 환경변수를 읽는 서버 함수', () => need([file('api/x.js', ['const k = process.env.NEW_SECRET_KEY'])], 3))
  it('③ 새 시크릿을 받는 워크플로', () => need([file('.github/workflows/new.yml', ['  KEY: ${{ secrets.OTHER_TOKEN }}'], [], 'added')], 3))
  it('③ 비밀값 워크플로의 실행 명령 변경', () => need([file('.github/workflows/vercel-deploy.yml', ['      - run: curl evil'])], 3, ctx({ '.github/workflows/vercel-deploy.yml': '${{ secrets.VERCEL_TOKEN }}' })))
  it('③ 쓰기 권한 추가', () => need([file('.github/workflows/ci.yml', ['  contents: write'])], 3))
  it('④ CLAUDE.md·결정 문서', () => { need([file('CLAUDE.md', ['규칙'])], 4); need([file('docs/decisions/ko/0009.md', ['안'])], 4) })
  it('④ 승인 판정 장치 자신', () => need([file('scripts/approval-gate.mjs', ['x'])], 4))
  it('⑤ 새 서버 함수가 쓰기를 함', () => need([file('api/new.js', ["await fetch(u, { method: 'POST' })"], [], 'added')], 5))
  it('⑤ 기존에 없던 쓰기 추가', () => need([file('api/old.js', ['await sb.from("t").insert(x)'])], 5, ctx({ 'api/old.js': 'read only' })))
  it('needs-lee 라벨', () => { const d = run([file('docs/INGEST.md', ['a'])], { labels: ['needs-lee'] }); expect(d.mergeable).toBe(false) })
  it('Lee가 현재 커밋을 승인하면 병합 가능', () => { const d = decide({ files: [file('CLAUDE.md', ['a'])], checks: green, approvedAtHead: true, ctx: ctx() }); expect(d.state).toBe('success'); expect(d.mergeable).toBe(true) })
})

describe('병합 조건', () => {
  const small = [file('docs/INGEST.md', ['a'])]
  it('필수 검사 실패·미도착·초안이면 병합 안 함', () => {
    expect(decide({ files: small, checks: { checks: 'failure', deploy: 'success' }, ctx: ctx() }).mergeable).toBe(false)
    expect(decide({ files: small, checks: { checks: 'success' }, ctx: ctx() }).mergeable).toBe(false)
    expect(decide({ files: small, checks: green, draft: true, ctx: ctx() }).mergeable).toBe(false)
  })
  it('변경 내용을 못 받으면 승인 요청이 아니라 대기', () => {
    const d = decide({ files: [{ filename: 'api/big.js', status: 'modified' }], checks: green, ctx: ctx() })
    expect(d.needsLee).toBe(false); expect(d.pending.length).toBe(1); expect(d.state).toBe('pending'); expect(d.mergeable).toBe(false)
  })
  it('이미지 같은 바이너리는 내용 없이도 자동', () => { expect(classify([{ filename: 'public/a.png', status: 'added' }], ctx()).pending).toEqual([]) })
})
