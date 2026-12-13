// translation_usage 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, ADM] = [U(1), U(4)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role;
`)
await db.exec(read('20261207000000_platform_core.sql'))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
await db.exec(read('20261219000000_translation_usage.sql'))
await db.exec(readFileSync(new URL('./translation_usage_production_check.sql', import.meta.url), 'utf8'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@example.com'),('${ADM}','admin@example.com'); update public.profiles set role='admin' where id='${ADM}';`)

const as = async (role, uid, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const q = (role, uid, sql, p = []) => as(role, uid, () => db.query(sql, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const rec = (args, role = 'service_role') => q(role, null, `select public.record_translation_usage($1,$2,$3,$4,$5,$6)`, args)

// 회원·익명은 기록할 수 없다(비용 집계 위조 차단)
assert.equal((await rec(['m', 'ai', 1, 1, 0, 1], 'authenticated')).ok, false, '회원 직접 기록 거절')
assert.equal((await rec(['m', 'ai', 1, 1, 0, 1], 'anon')).ok, false, '익명 직접 기록 거절')
// 서버 기록: 같은 날·같은 모델은 한 줄에 더해진다
{ const r0 = await rec(['claude-haiku-5-5', 'ai', 300, 40, 0.00005, 900]); assert.equal(r0.ok, true, r0.msg) }
assert.equal((await rec(['claude-haiku-5-5', 'ai', 200, 30, 0.000035, 700])).ok, true)
assert.equal((await rec(['claude-haiku-5-5', 'ai_failed', 0, 0, 0, 25000])).ok, true)
for (let i = 0; i < 3; i++) assert.equal((await rec(['claude-haiku-5-5', 'reused', 0, 0, 0, 0])).ok, true)
assert.equal((await rec(['m', 'other', 0, 0, 0, 0])).ok, false, '모르는 종류 거절')
assert.equal((await rec(['m', 'ai', -1, 0, 0, 0])).ok, false, '음수 거절')
const all = await db.query(`select * from public.translation_usage_daily`).then((r) => ({ ok: true, rows: r.rows }))
assert.equal(all.ok, true); assert.equal(all.rows.length, 1, '하루·모델당 한 줄')
const u = all.rows[0]
assert.deepEqual([u.ai_calls, u.ai_failures, u.reused, Number(u.input_tokens), Number(u.output_tokens), Number(u.ai_ms)], [2, 1, 3, 500, 70, 26600])
assert.equal(Number(u.cost_usd).toFixed(6), '0.000085')
// 재사용률 = reused / (reused + ai_calls) = 3/5
assert.equal(u.reused / (u.reused + u.ai_calls), 0.6)
// 읽기: 관리자만
assert.equal((await q('authenticated', A, `select * from public.translation_usage_daily`)).rows?.length ?? 0, 0, '일반 회원은 못 본다')
assert.equal((await q('authenticated', ADM, `select * from public.translation_usage_daily`)).rows.length, 1, '관리자는 본다')
assert.equal((await q('anon', null, `select * from public.translation_usage_daily`)).ok, false, '익명 거절')
assert.equal((await q('authenticated', ADM, `update public.translation_usage_daily set cost_usd = 0`)).ok, false, '관리자도 직접 고치지 못한다')
console.log('translation_usage: 통과')
