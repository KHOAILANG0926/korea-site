// listing_applications(지원·만료) 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [OWN, A, B, ADM, BOT] = [U(1), U(2), U(3), U(4), U(5)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated; grant usage on schema auth to anon, authenticated;`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${OWN}','o@x.com'),('${A}','a@x.com'),('${B}','b@x.com'),('${ADM}','adm@x.com'),('${BOT}','bot@x.com'); update public.profiles set role='admin' where id='${ADM}';`)
// 적용 전부터 있던 등록물(기존 줄): 적용 뒤 30일 만료가 채워져야 한다.
await db.exec(`insert into public.listings(id, kind, owner_id, title) values ('10000000-0000-0000-0000-000000000001','job','${OWN}','Kho hàng')`)
await db.exec(sql('../migrations/20261222000000_listing_applications.sql'))
await db.exec(sql('./listing_applications_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => { assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`); return r }
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const L1 = '10000000-0000-0000-0000-000000000001'

// ── 만료 ──
assert.equal((await db.query(`select expires_at from public.listings where id=$1`, [L1])).rows[0].expires_at, null, '기존 줄은 마감일을 만들지 않음(상시)')
const L2 = ok(await run(OWN, `insert into public.listings(kind, owner_id, title) values ('job',$1,'Bếp') returning id`, [OWN]), '새 등록').rows[0].id
assert.equal((await db.query(`select expires_at from public.listings where id=$1`, [L2])).rows[0].expires_at, null, '마감일 없이 등록하면 빈 값(기본 기간 없음)')
assert.equal((await run(A, `select id from public.listings where id=$1`, [L2])).rows.length, 1, '마감일 없는 글은 계속 보임')
ok(await run(OWN, `update public.listings set expires_at = now() + interval '400 days' where id=$1`, [L2]), '업체가 정한 기간은 상한 없음')
assert.equal((await db.query(`select always_open from public.listings where id=$1`, [L2])).rows[0].always_open, false, '마감일 미기재는 상시 채용이 아님(구분)')
no(await run(OWN, `update public.listings set always_open = true where id=$1`, [L2]), '마감일과 상시 채용은 함께 둘 수 없음', /listings_period_one/)
ok(await run(OWN, `update public.listings set expires_at = null, always_open = true where id=$1`, [L2]), '상시 채용으로 바꿀 수 있음')
ok(await run(OWN, `update public.listings set always_open = false where id=$1`, [L2]), '마감일 미기재로 되돌릴 수 있음')
no((await run(A, `update public.listings set expires_at = now() + interval '10 days' where id=$1 returning id`, [L2])).n === 1 ? { ok: true } : { ok: false }, '남의 글은 갱신 못 함')
await db.exec(`update public.listings set expires_at = now() - interval '1 minute' where id='${L1}'`)
assert.equal((await run(A, `select id from public.listings where id=$1`, [L1])).rows.length, 0, '만료된 글은 남에게 안 보임')
assert.equal((await run(null, `select id from public.listings where id=$1`, [L1])).rows.length, 0, '만료된 글은 익명에게 안 보임')
assert.equal((await run(OWN, `select id from public.listings where id=$1`, [L1])).rows.length, 1, '작성자는 만료된 글을 봄(갱신하려고)')
assert.equal((await run(ADM, `select id from public.listings where id=$1`, [L1])).rows.length, 1, '관리자는 봄')
no(await run(A, `select public.apply_listing($1,'')`, [L1]), '만료된 글엔 지원 못 함', /not_found/)
ok(await run(OWN, `update public.listings set expires_at = now() + interval '30 days' where id=$1`, [L1]), '마감 뒤 연장')
assert.equal((await run(A, `select id from public.listings where id=$1`, [L1])).rows.length, 1, '갱신하면 다시 보임')

// ── 간편 지원 ──
no(await run(null, `select public.apply_listing($1,'')`, [L2]), '익명은 지원 못 함')
no(await run(OWN, `select public.apply_listing($1,'')`, [L2]), '내 글엔 지원 못 함', /own_listing/)
const AP = ok(await run(A, `select public.apply_listing($1,'Tôi có visa D-10') id`, [L2]), '지원').rows[0].id
no(await run(A, `select public.apply_listing($1,'')`, [L2]), '진행 중 중복 지원 불가', /already_applied/)
no(await run(A, `insert into public.listing_applications(listing_id, applicant_id, owner_id) values ($1,$2,$3)`, [L2, B, OWN]), '직접 쓰기 불가')
no(await run(A, `update public.listing_applications set status='accepted' where id=$1`, [AP]), '직접 상태 변경 불가')
assert.equal((await db.query(`select count(*)::int n from public.notices where member_id=$1 and link='/jobs/hiring'`, [OWN])).rows[0].n, 1, '작성자에게 지원 알림')
// 읽기 범위
assert.equal((await run(A, `select id from public.listing_applications`)).rows.length, 1, '지원자는 자기 지원을 봄')
assert.equal((await run(OWN, `select id from public.listing_applications`)).rows.length, 1, '작성자는 받은 지원을 봄')
assert.equal((await run(B, `select id from public.listing_applications`)).rows.length, 0, '다른 회원은 못 봄')
// 상태 흐름
no(await run(A, `select public.set_application_status($1,'accepted')`, [AP]), '지원자는 결정 못 함', /invalid_status/)
no(await run(B, `select public.set_application_status($1,'withdrawn')`, [AP]), '남은 못 바꿈', /not_found/)
ok(await run(OWN, `select public.set_application_status($1,'viewed')`, [AP]), '작성자 확인')
ok(await run(OWN, `select public.set_application_status($1,'accepted')`, [AP]), '작성자 합격')
ok(await run(OWN, `select public.set_application_status($1,'viewed')`, [AP]), '결정 뒤 확인은 무시(되돌리지 않음)')
assert.equal((await db.query(`select status from public.listing_applications where id=$1`, [AP])).rows[0].status, 'accepted')
assert.equal((await db.query(`select count(*)::int n from public.notices where member_id=$1 and link='/jobs/applied'`, [A])).rows[0].n, 1, '지원자에게 결과 알림')
no(await run(A, `select public.set_application_status($1,'withdrawn')`, [AP]), '결정 뒤 취소 불가', /decided/)
// 취소 뒤 다시 지원
const AP2 = ok(await run(B, `select public.apply_listing($1,'') id`, [L2]), 'B 지원').rows[0].id
ok(await run(B, `select public.set_application_status($1,'withdrawn')`, [AP2]), '지원 취소')
no(await run(OWN, `select public.set_application_status($1,'accepted')`, [AP2]), '취소된 지원은 결정 못 함', /withdrawn/)
assert.equal(ok(await run(B, `select public.apply_listing($1,'다시') id`, [L2]), '취소 뒤 다시 지원').rows[0].id, AP2)
// 차단·정지·수집 글·숨김
ok(await run(OWN, `insert into public.blocks(blocker_id, blocked_id) values ($1,$2)`, [OWN, B]), '작성자가 B 차단')
const L3 = ok(await run(OWN, `insert into public.listings(kind, owner_id, title) values ('job',$1,'Ca đêm') returning id`, [OWN]), '새 글').rows[0].id
no(await run(B, `select public.apply_listing($1,'')`, [L3]), '차단된 회원은 지원 못 함', /not_found/)
await db.exec(`insert into public.member_suspensions(member_id, until) values ('${A}', now() + interval '1 day')`)
no(await run(A, `select public.apply_listing($1,'')`, [L3]), '정지 회원은 지원 못 함', /suspended/)
await db.exec(`delete from public.member_suspensions where member_id='${A}'`)
const L4 = (await db.query(`insert into public.listings(kind, owner_id, title, attrs) values ('job','${BOT}','수집 공고','{"source":"worknet"}') returning id`)).rows[0].id
no(await run(A, `select public.apply_listing($1,'')`, [L4]), '수집 글엔 간편 지원 없음', /external_listing/)
ok(await run(OWN, `update public.listings set hidden=true where id=$1`, [L3]), '숨김')
no(await run(A, `select public.apply_listing($1,'')`, [L3]), '숨긴 글엔 지원 못 함', /not_found/)
no(await run(A, `select public.apply_listing($1,$2)`, [L2, 'x'.repeat(1001)]), '긴 글 거절')
console.log('listing_applications: 시험 통과')
