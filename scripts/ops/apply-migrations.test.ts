import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { run } from './apply-migrations.mjs'

const env = { SUPABASE_ACCESS_TOKEN: 't', SUPABASE_PROJECT_REF: 'ref1', GITHUB_REF: 'refs/heads/master' }
function setup() { const d = mkdtempSync(join(tmpdir(), 'm-')); mkdirSync(join(d, 'migrations')); mkdirSync(join(d, 'tests')); writeFileSync(join(d, 'migrations/20260101000000_a.sql'), 'select 1'); writeFileSync(join(d, 'migrations/20260101000100_b.sql'), 'select 2'); writeFileSync(join(d, 'tests/x_production_check.sql'), 'select 3'); return join(d, 'migrations') }
function fake(opts: { applied?: string[]; failOn?: string } = {}) {
  const queries: string[] = []
  const f = async (_u: string, init: any) => {
    const q = JSON.parse(init.body).query as string; queries.push(q)
    if (opts.failOn && q.includes(opts.failOn)) return { status: 400, text: async () => '{"message":"syntax error"}' }
    return { status: 200, text: async () => JSON.stringify(q.startsWith('select version') ? (opts.applied ?? []).map((version) => ({ version })) : []) }
  }
  return { f, queries }
}
describe('apply-migrations', () => {
  it('순서대로 적용하고 기록한 뒤 운영 확인 SQL을 실행한다', async () => {
    const m = fake(); const r = await run({ env, fetch: m.f, migrationsDir: setup(), log: () => undefined })
    expect(r.applied).toBe(2); const joined = m.queries.join('\n')
    expect(joined.indexOf('select 1')).toBeLessThan(joined.indexOf('select 2')); expect(joined).toContain("values ('20260101000000', 'a')"); expect(m.queries.at(-1)).toBe('select 3')
  })
  it('이미 적용된 버전은 건너뛴다', async () => {
    const m = fake({ applied: ['20260101000000'] }); expect((await run({ env, fetch: m.f, migrationsDir: setup(), log: () => undefined })).applied).toBe(1)
  })
  it('병합 전 브랜치에서는 DB를 건드리지 않는다', async () => {
    const m = fake(); await expect(run({ env: { ...env, GITHUB_REF: 'refs/heads/claude/x' }, fetch: m.f, migrationsDir: setup(), log: () => undefined })).rejects.toThrow(/병합 전/)
    expect(m.queries.length).toBe(0)
  })
  it('실패하면 원문 오류로 멈추고 뒤 파일은 적용하지 않는다', async () => {
    const m = fake({ failOn: 'select 1' }); await expect(run({ env, fetch: m.f, migrationsDir: setup(), log: () => undefined })).rejects.toThrow(/syntax error/)
    expect(m.queries.some((q) => q.includes('select 2'))).toBe(false)
  })
})
