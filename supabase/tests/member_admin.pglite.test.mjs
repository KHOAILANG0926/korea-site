// member_admin 마이그레이션 시험(PGlite): 기존 마이그레이션 위에 member_admin을 얹어 권한·정지 규칙을 확인한다.
// 실행: npm run test:db  (운영·클라우드 DB 접속 없음)
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, ADM, ADM2] = [U(1), U(2), U(4), U(5)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;`)
await db.exec(sql('../migrations/20261207000000_platform_core.sql')); await db.exec(sql('../migrations/20261209000000_listings_extension.sql'))
// 실제 Supabase처럼 새 표에 로그인·익명 역할의 모든 권한이 기본으로 붙는 상황을 재현
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
await db.exec(sql('../migrations/20261210000000_member_admin.sql'))
await db.exec(sql('../migrations/20261211000000_member_admin_grants.sql'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${ADM}','adm@x.com'),('${ADM2}','adm2@x.com'); update public.profiles set role='admin' where id in ('${ADM}','${ADM2}');`)
await db.exec(sql('./member_admin_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec('reset role') } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const role = async (id) => (await db.query(`select role from public.profiles where id=$1`, [id])).rows[0].role

// 권한 변경
no(await run(A, `select public.admin_set_role($1,'admin')`, [B]), '일반 회원은 권한 변경 불가', /forbidden/)
no(await run(null, `select public.admin_set_role($1,'admin')`, [B]), '익명은 실행 자체 불가')
ok(await run(ADM, `select public.admin_set_role($1,'admin')`, [B]), '관리자는 권한 부여'); assert.equal(await role(B), 'admin')
no(await run(ADM, `select public.admin_set_role($1,'user')`, [ADM]), '자기 자신은 못 바꿈', /self/)
no(await run(ADM, `select public.admin_set_role($1,'boss')`, [A]), '모르는 권한 거절', /invalid_role/)
ok(await run(ADM, `select public.admin_set_role($1,'user')`, [B]), '권한 회수'); assert.equal(await role(B), 'user')

// 정지
const future = `now() + interval '1 day'`
no(await run(A, `select public.admin_suspend($1, ${future}, 'x')`, [B]), '일반 회원은 정지 불가', /forbidden/)
no(await run(ADM, `select public.admin_suspend($1, ${future}, 'x')`, [ADM2]), '관리자는 정지 불가', /forbidden/)
no(await run(ADM, `select public.admin_suspend($1, now() - interval '1 day', 'x')`, [A]), '과거 시각 거절', /invalid_until/)
ok(await run(ADM, `select public.admin_suspend($1, ${future}, '스팸')`, [A]), '정지')
assert.equal((await run(B, `select * from public.member_suspensions`)).rows.length, 0, '남의 정지 기록은 안 보임')
assert.equal((await run(A, `select * from public.member_suspensions`)).rows.length, 1, '본인 정지 기록은 보임')
assert.equal((await run(ADM, `select * from public.member_suspensions`)).rows.length, 1, '관리자는 봄')
no(await run(A, `insert into public.listings(kind,title) values ('job','x')`), '정지 회원은 글 등록 불가')
ok(await run(B, `insert into public.listings(kind,title) values ('job','x')`), '다른 회원은 등록 가능')
no(await run(A, `insert into public.friends(b_id) values ($1)`, [B]), '정지 회원은 친구 요청 불가')
ok(await run(A, `update public.profiles set bio='읽기·내 정보 수정은 가능' where id=$1`, [A]), '정지 중에도 내 정보 수정')
const th = (await run(B, `select public.open_direct($1)`, [A])); ok(th, '대화 열기'); const tid = th.rows[0].open_direct
no(await run(A, `insert into public.messages(thread_id,body) values ($1,'hi')`, [tid]), '정지 회원은 메시지 불가')
ok(await run(B, `insert into public.messages(thread_id,body) values ($1,'hi')`, [tid]), '상대는 보낼 수 있음')
no(await run(A, `select public.is_suspended($1)`, [B]), '남의 정지 여부는 물어볼 수 없다(인자 없는 함수)')
// 해제
ok(await run(ADM, `select public.admin_suspend($1, null)`, [A]), '해제')
ok(await run(A, `insert into public.listings(kind,title) values ('job','y')`), '해제 뒤 등록 가능')
// 기록
const log = await run(ADM, `select action from public.admin_actions order by created_at`)
assert.ok(log.rows.length === 4 && log.rows.some((r) => r.action === 'suspend') && log.rows.some((r) => r.action === 'unsuspend'), '관리 기록')
assert.equal((await run(A, `select * from public.admin_actions`)).rows.length, 0, '일반 회원은 관리 기록을 못 봄')
no(await run(ADM, `insert into public.admin_actions(action) values ('set_role')`), '관리자도 기록을 직접 쓰지 못함(함수로만)')
console.log('member_admin pglite test passed')
