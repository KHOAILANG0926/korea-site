// profile_private_fields 마이그레이션 시험(PGlite, #89): 다른 회원은 전화·약관·수신 동의를 못 읽고 본인만 읽는다.
// 실행: npm run test:db  (운영·클라우드 DB 접속 없음)
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const A = '00000000-0000-0000-0000-000000000001', B = '00000000-0000-0000-0000-000000000002'
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;`)
// 프로필 표를 만들고 고친 마이그레이션만 차례로 얹는다(다른 표 마이그레이션은 이 시험과 무관).
await db.exec(sql('../migrations/20261207000000_platform_core.sql')); await db.exec(sql('../migrations/20261209000000_listings_extension.sql'))
// 실제 Supabase처럼 새 표에 로그인·익명 역할의 모든 권한이 기본으로 붙는 상황을 재현
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated; grant select on public.profiles to anon')
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261221000000_profile_private_fields']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com');
update public.profiles set phone='010-1234-5678', marketing_opt_in=true, terms_accepted_at=now() where id='${A}';`)
await db.exec(sql('./profile_private_fields_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec('reset role') } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))

for (const col of ['phone', 'marketing_opt_in', 'terms_accepted_at', '*']) {
  const r = await run(B, `select ${col} from public.profiles`)
  assert.equal(r.ok, false, `다른 회원은 ${col}을 읽을 수 없음`); assert.match(r.msg, /permission denied/)
}
const pub = await run(B, `select id, nickname, country, language, bio, role, nationality, avatar_url, last_seen, created_at from public.profiles where id=$1`, [A])
assert.equal(pub.ok, true, pub.msg); assert.equal(pub.rows.length, 1, '공개 칸은 그대로 읽힘')
const own = await run(A, `select * from public.my_private_profile()`)
assert.equal(own.ok, true, own.msg); assert.equal(own.rows[0].phone, '010-1234-5678'); assert.equal(own.rows[0].marketing_opt_in, true)
const other = await run(B, `select * from public.my_private_profile()`)
assert.equal(other.rows[0].phone, null, '함수는 부른 사람 본인 것만 돌려줌')
assert.equal((await run(null, `select * from public.my_private_profile()`)).ok, false, '익명은 함수 실행 불가')
assert.equal((await run(null, `select nickname from public.profiles`)).ok, false, '익명은 프로필 표 읽기 불가')
const upd = await run(A, `update public.profiles set phone='010-0000-0000', nickname='a2' where id=$1`, [A])
assert.equal(upd.ok, true, `본인 수정은 그대로 — ${upd.msg}`)
assert.equal((await db.query(`select phone from public.profiles where id=$1`, [A])).rows[0].phone, '010-0000-0000')
console.log('profile_private_fields: OK')
