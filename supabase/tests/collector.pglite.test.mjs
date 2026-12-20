// collector 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; -- Supabase 서비스 역할은 RLS를 건너뜀
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated; -- 실제 Supabase 기본 권한 재현
create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text); -- 금고 흉내(시험용)
insert into vault.decrypted_secrets values ('collector_cron_key', 'k-1');
`)
const sql = read('../migrations/20261227000000_collector.sql')
await db.exec(sql)
await db.exec(sql) // 다시 적용해도 오류 없음·줄이 늘지 않음
await db.exec(read('./collector_production_check.sql'))
const one = async (q, p) => (await db.query(q, p)).rows[0]
assert.equal((await one(`select count(*)::int n from public.collector_state`)).n, 2)
// 회원·비회원은 표·함수에 닿지 못함
for (const role of ['anon', 'authenticated']) {
  await db.exec(`set role ${role}`)
  await assert.rejects(db.query(`select * from public.collector_queue`), /permission denied/)
  await assert.rejects(db.query(`select public.collector_key_ok('k-1')`), /permission denied/)
  await db.exec(`reset role`)
}
// 서비스 역할: 열쇠 확인·차례 잡기(겹치지 않음)·끝내기·실패 횟수
await db.exec(`set role service_role`)
assert.equal((await one(`select public.collector_key_ok('k-1') ok`)).ok, true)
assert.equal((await one(`select public.collector_key_ok('k-2') ok`)).ok, false)
assert.equal((await db.query(`select * from public.collector_claim('work24_discover', 300)`)).rows.length, 1)
assert.equal((await db.query(`select * from public.collector_claim('work24_discover', 300)`)).rows.length, 0, '실행 중이면 다시 잡지 못함')
await db.query(`select public.collector_finish('work24_discover', now(), '{"queued":3}'::jsonb, '20261218', 3)`)
const st = await one(`select busy_until, day_kst, day_count, last_result from public.collector_state where task = 'work24_discover'`)
assert.equal(st.busy_until, null); assert.equal(st.day_kst, '20261218'); assert.equal(st.day_count, 3); assert.deepEqual(st.last_result, { queued: 3 })
assert.equal((await one(`select count(*)::int n from public.collector_runs`)).n, 1)
await db.exec(`insert into public.collector_queue (source, source_id) values ('work24', 'K171112612140061'), ('work24', 'K180112612140044')`)
for (let i = 0; i < 3; i++) await db.query(`select public.collector_fail(array['K171112612140061'], 3)`)
assert.equal((await one(`select status, tries from public.collector_queue where source_id = 'K171112612140061'`)).status, 'failed')
assert.equal((await one(`select status from public.collector_queue where source_id = 'K180112612140044'`)).status, 'pending')
await assert.rejects(db.query(`delete from public.collector_queue`), /permission denied/, '지우는 권한 없음')
await assert.rejects(db.query(`insert into public.collector_queue (source, source_id) values ('work24', 'bad')`), /check/)
// 꺼진 작업은 차례를 잡지 못함
await db.exec(`reset role`); await db.exec(`update public.collector_state set enabled = false where task = 'work24_recheck'`); await db.exec(`set role service_role`)
assert.equal((await db.query(`select * from public.collector_claim('work24_recheck', 300)`)).rows.length, 0)
await db.exec(`reset role`)
// 운영 확인 SQL은 RLS가 꺼지면 실패한다
await db.exec(`alter table public.collector_queue disable row level security`)
await assert.rejects(db.exec(read('./collector_production_check.sql')), /RLS 꺼짐/)
console.log('collector: 통과')
