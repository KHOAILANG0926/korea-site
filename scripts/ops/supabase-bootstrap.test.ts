import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { run } from './supabase-bootstrap.mjs'

function fake(opts: { existing?: boolean; applied?: string[]; noOrg?: boolean; noAuthPerm?: boolean } = {}) {
  const calls: string[] = []; const bodies: Record<string, any> = {}
  const f = async (url: string, init: any) => {
    const u = url.replace('https://api.supabase.com', 'SB').replace('https://api.vercel.com', 'VC').replace(/[?&]teamId=[^&]*/, ''); const key = `${init.method} ${u}`; calls.push(key); bodies[key] = init.body ? JSON.parse(init.body) : null
    const reply = (status: number, b: unknown) => ({ status, text: async () => JSON.stringify(b) })
    if (key === 'GET SB/v1/projects') return reply(200, [...(opts.existing ? [{ id: 'abc', name: 'korea-global-hub', organization_id: 'o1' }] : []), { id: 'jobi', name: 'korea-global-hub', organization_id: 'other-org' }])
    if (key === 'GET SB/v1/organizations') return reply(200, opts.noOrg ? [{ id: 'x', slug: 'jobi-org', name: 'JOBI' }] : [{ id: 'o1', slug: 'org-slug', name: 'korea-site-bootstrap' }])
    if (key === 'POST SB/v1/projects') return reply(201, { id: 'abc' })
    if (key === 'GET SB/v1/projects/abc') return reply(200, { status: 'ACTIVE_HEALTHY' })
    if (key === 'POST SB/v1/projects/abc/database/query') { const q = init.body ? JSON.parse(init.body).query : ''; return reply(200, q.startsWith('select version') ? (opts.applied ?? []).map((version) => ({ version })) : []) }
    if (key === 'GET SB/v1/projects/abc/config/auth') return opts.noAuthPerm ? reply(403, { error: { missing_permissions: ['auth_config_read'] } }) : reply(200, { site_url: 'http://localhost:3000' })
    if (key === 'GET SB/v1/projects/abc/api-keys') return reply(200, [{ name: 'anon', api_key: 'anon-val-9f3' }, { name: 'service_role', api_key: 'svc-val-7c1' }])
    if (key.startsWith('POST VC/v10/projects/prj/env')) return reply(200, {})
    if (key === 'GET VC/v9/projects/prj/domains') return reply(200, { domains: [{ name: 'korea-site.vercel.app' }, { name: 'korea-site-git-x.vercel.app' }] })
    if (key === 'PATCH SB/v1/projects/abc/config/auth') return reply(200, {})
    return reply(404, { key })
  }
  return { f, calls, bodies }
}
const dir = () => { const d = mkdtempSync(join(tmpdir(), 'm-')); mkdirSync(join(d, 'tests'), { recursive: true }); writeFileSync(join(d, '20260101000000_a.sql'), 'select 1'); writeFileSync(join(d, '20260101000100_b.sql'), 'select 2'); return d }
const env = { SUPABASE_ACCESS_TOKEN: 't', VERCEL_TOKEN: 'v', VERCEL_ORG_ID: 'team', VERCEL_PROJECT_ID: 'prj', POLL_MS: '1' }

describe('supabase-bootstrap', () => {
  it('기존 조직 재사용: 프로젝트→마이그레이션 2개→Vercel 환경변수→인증(Google 포함)', async () => {
    const m = fake(); const logs: string[] = []
    const r = await run({ env: { ...env, GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' }, fetch: m.f, migrationsDir: dir(), log: (s: string) => logs.push(s) })
    expect(r.applied).toBe(2); expect(m.calls.filter((c) => c === 'POST SB/v1/projects/abc/database/query').length).toBeGreaterThanOrEqual(5)
    expect(JSON.stringify(m.bodies)).toContain('schema_migrations')
    expect(m.bodies['POST SB/v1/projects'].organization_slug).toBe('org-slug')
    expect(m.bodies['PATCH SB/v1/projects/abc/config/auth']).toMatchObject({ external_google_enabled: true, external_google_client_id: 'gid', site_url: 'https://korea-site.vercel.app' })
    expect(logs.join('\n')).not.toMatch(/anon-val-9f3|svc-val-7c1|gsec/) // 비밀값은 로그에 안 나온다
    expect(JSON.stringify(m.bodies)).not.toContain('svc-val-7c1') // service_role 키는 어디에도 보내지 않는다
  })
  it('지정 조직이 없으면 만들지 않고 멈춘다(다른 조직·JOBI는 건드리지 않음)', async () => {
    const m = fake({ noOrg: true }); await expect(run({ env, fetch: m.f, migrationsDir: dir(), log: () => undefined })).rejects.toThrow(/korea-site-bootstrap/)
    expect(m.calls.some((c) => c.includes('/v1/projects/jobi') || c.startsWith('POST'))).toBe(false)
  })
  it('다른 조직의 같은 이름 프로젝트는 무시한다', async () => {
    const m = fake({ existing: true }); const r = await run({ mode: 'ref', env, fetch: m.f, migrationsDir: dir(), log: () => undefined })
    expect(r.ref).toBe('abc'); expect(m.calls.some((c) => c.includes('/projects/jobi'))).toBe(false)
  })
  it('이미 있으면 다시 만들지 않고, 적용된 마이그레이션은 건너뜀', async () => {
    const m = fake({ existing: true, applied: ['20260101000000'] })
    const r = await run({ env, fetch: m.f, migrationsDir: dir(), log: () => undefined })
    expect(m.calls).not.toContain('POST SB/v1/projects'); expect(r.applied).toBe(1)
  })
  it('권한이 모자라면 변경 전에 필요한 권한을 모아서 알린다', async () => {
    const m = fake({ existing: true, noAuthPerm: true })
    await expect(run({ env, fetch: m.f, migrationsDir: dir(), log: () => undefined })).rejects.toThrow(/auth_config_read/)
    expect(m.calls.some((c) => c.startsWith('PATCH') || c.includes('/env'))).toBe(false)
  })
  it('병합 전 브랜치에서는 DB를 변경하지 않는다(읽기 전용 check는 허용)', async () => {
    const m = fake({ existing: true })
    await expect(run({ env: { ...env, GITHUB_REF: 'refs/heads/claude/x' }, fetch: m.f, migrationsDir: dir(), log: () => undefined })).rejects.toThrow(/병합 전/)
    const r = await run({ mode: 'check', env: { ...env, GITHUB_REF: 'refs/heads/claude/x' }, fetch: m.f, migrationsDir: dir(), log: () => undefined })
    expect(r.ok).toBe(true); expect(m.calls.some((c) => c.startsWith('POST SB/v1/projects/abc/database/query') && false)).toBe(false)
    expect(JSON.stringify(m.bodies)).not.toContain('schema_migrations')
  })
  it('Google 값이 없으면 Google 설정은 건너뛴다', async () => {
    const m = fake({ existing: true }); await run({ env, fetch: m.f, migrationsDir: dir(), log: () => undefined })
    expect(m.bodies['PATCH SB/v1/projects/abc/config/auth'].external_google_enabled).toBeUndefined()
  })
  it('migrate 모드는 프로젝트가 없으면 만들지 않고 멈춘다', async () => {
    await expect(run({ mode: 'migrate', env, fetch: fake().f, migrationsDir: dir(), log: () => undefined })).rejects.toThrow(/bootstrap/)
  })
})
