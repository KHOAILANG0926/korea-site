// staff_role(직원 권한) 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [OWN, A, STF, ADM] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated; grant usage on schema auth to anon, authenticated;`)
// 공고·신고·회원 권한에 닿는 앞선 마이그레이션(listing_applications 시험과 같은 순서)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location', '20261222000000_listing_applications']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${OWN}','o@x.com'),('${A}','a@x.com'),('${STF}','s@x.com'),('${ADM}','adm@x.com'); update public.profiles set role='admin' where id='${ADM}';`)
await db.exec(sql('../migrations/20261226000000_staff_role.sql'))
await db.exec(sql('./staff_role_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => { assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`); return r }
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const role = async (id) => (await db.query(`select role from public.profiles where id=$1`, [id])).rows[0].role
const row = async (id) => (await db.query(`select hidden, title, attrs from public.listings where id=$1`, [id])).rows[0]
const logs = async (action) => (await db.query(`select * from public.admin_actions where action=$1 order by created_at`, [action])).rows

// 권한 주기: 관리자만, staff 값 허용
no(await run(A, `select public.admin_set_role($1,'staff')`, [STF]), '일반 회원은 직원 지정 불가', /forbidden/)
ok(await run(ADM, `select public.admin_set_role($1,'staff')`, [STF]), '관리자가 직원 지정'); assert.equal(await role(STF), 'staff')
no(await run(STF, `select public.admin_set_role($1,'staff')`, [A]), '직원은 권한을 줄 수 없음', /forbidden/)
no(await run(STF, `select public.admin_suspend($1, now() + interval '1 day', 'x')`, [A]), '직원은 회원 정지 불가', /forbidden/)
assert.equal((await run(STF, `select * from public.admin_actions`)).rows.length, 0, '직원은 관리 기록을 못 봄(관리자만)')
no(await run(STF, `insert into public.admin_actions(action) values ('listing_edit')`), '직원도 관리 기록을 직접 못 씀')

// 공고: 남의 숨긴 공고 보기·고치기
const L = ok(await run(OWN, `insert into public.listings(kind, owner_id, title) values ('job',$1,'원래 제목') returning id`, [OWN]), '공고 등록').rows[0].id
await db.exec(`update public.listings set hidden = true where id='${L}'`)
assert.equal((await run(A, `select id from public.listings where id=$1`, [L])).rows.length, 0, '일반 회원은 숨긴 공고 못 봄')
assert.equal((await run(STF, `select id from public.listings where id=$1`, [L])).rows.length, 1, '직원은 숨긴 공고를 봄')
assert.equal((await run(A, `update public.listings set title='x' where id=$1 returning id`, [L])).rows.length, 0, '일반 회원은 남의 공고 못 고침')
ok(await run(STF, `update public.listings set title='직원이 고침', hidden=false where id=$1`, [L]), '직원은 남의 공고를 고침')
assert.equal((await row(L)).title, '직원이 고침')
const edits = await logs('listing_edit'); assert.equal(edits.length, 1, '직원 수정은 자동 기록'); assert.equal(edits[0].admin_id, STF); assert.equal(edits[0].listing_id, L)
assert.deepEqual(edits[0].detail.fields.sort(), ['hidden', 'title'], '바뀐 칸만 기록')
ok(await run(OWN, `update public.listings set title='작성자가 고침' where id=$1`, [L]), '작성자 수정')
assert.equal((await logs('listing_edit')).length, 1, '작성자 본인 수정은 기록하지 않음')
await db.exec(`update public.listings set price='1' where id='${L}'`) // 수집기처럼 로그인 없는 쓰기
assert.equal((await logs('listing_edit')).length, 1, '로그인 없는 쓰기(수집기)는 기록하지 않음')

// 휴지통: 숨김 + 기록, 줄은 남음, 되살리기
no(await run(A, `select public.staff_trash_listing($1,'스팸')`, [L]), '일반 회원은 휴지통 불가', /forbidden/)
no(await run(null, `select public.staff_trash_listing($1,'스팸')`, [L]), '익명은 실행 불가')
ok(await run(STF, `select public.staff_trash_listing($1,'중복 공고')`, [L]), '직원이 휴지통으로')
let r = await row(L); assert.equal(r.hidden, true, '휴지통 = 숨김'); assert.equal(r.attrs.trashed.reason, '중복 공고'); assert.equal(r.attrs.trashed.by, STF)
assert.equal((await db.query(`select count(*)::int n from public.listings where id=$1`, [L])).rows[0].n, 1, '줄은 지우지 않음')
assert.equal((await logs('listing_trash')).length, 1, '휴지통 기록'); assert.equal((await logs('listing_edit')).length, 1, '휴지통은 수정 기록에 겹쳐 남지 않음')
assert.equal((await run(A, `select id from public.listings where id=$1`, [L])).rows.length, 0, '휴지통 공고는 사이트에 안 보임')
no(await run(STF, `delete from public.listings where id=$1 returning id`, [L]).then((x) => (x.ok && x.rows.length === 0 ? { ok: false } : x)), '직원도 실제 삭제는 못 함')
ok(await run(STF, `select public.staff_restore_listing($1)`, [L]), '되살리기')
r = await row(L); assert.equal(r.hidden, false, '휴지통 전 상태(공개)로 돌아옴'); assert.equal(r.attrs.trashed, undefined, '휴지통 표시 지움')
no(await run(STF, `select public.staff_restore_listing($1)`, [L]), '휴지통이 아닌 공고는 되살리기 거절', /not_trashed/)
assert.equal((await logs('listing_restore')).length, 1, '되살리기 기록')

// 신고: 직원이 보고 처리
const R = ok(await run(A, `insert into public.reports(reporter_id, target_kind, target_id, reason) values ($1,'listing',$2,'사기') returning id`, [A, L]), '신고').rows[0].id
assert.equal((await run(STF, `select id from public.reports`)).rows.length, 1, '직원은 신고를 봄')
ok(await run(STF, `update public.reports set status='resolved' where id=$1`, [R]), '직원이 신고 처리')

// 직원 권한 회수 뒤에는 아무것도 못 함
ok(await run(ADM, `select public.admin_set_role($1,'user')`, [STF]), '직원 해제')
no(await run(STF, `select public.staff_trash_listing($1,'x')`, [L]), '해제 뒤 휴지통 불가', /forbidden/)
console.log('staff_role 시험 통과')
