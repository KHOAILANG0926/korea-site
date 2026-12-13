// room_members 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (f) => readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, C, D] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;
`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(f))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261219000000_room_members']) await db.exec(sql(f))
await db.exec(readFileSync(new URL('./room_members_production_check.sql', import.meta.url), 'utf8'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${C}','c@x.com'),('${D}','d@x.com');`)
const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const members = async (t) => (await db.query(`select member_id from public.thread_members where thread_id = $1 order by member_id`, [t])).rows.map((r) => r.member_id)

const t = (await run(A, `select public.create_room('모임') id`)).rows[0].id
// 친구: A-B 수락, A-C 대기, D는 친구 아님
ok(await run(A, `insert into public.friends(a_id,b_id) values ($1,$2)`, [A, B]), '친구 요청')
ok(await run(B, `update public.friends set status='accepted' where a_id=$1 and b_id=$2`, [A, B]), '친구 수락')
ok(await run(A, `insert into public.friends(a_id,b_id) values ($1,$2)`, [A, C]), '친구 요청(대기)')

// 초대
ok(await run(A, `select public.invite_to_room($1,$2)`, [t, B]), '친구 초대')
assert.deepEqual(await members(t), [A, B], '초대된 친구가 참여자')
assert.ok((await run(B, `select text, link from public.notices`)).rows.some((r) => /초대했어요/.test(r.text) && r.link === `/chat/${t}`), '초대 알림')
no(await run(A, `select public.invite_to_room($1,$2)`, [t, B]), '이미 참여자 초대 거절', /already_member/)
no(await run(A, `select public.invite_to_room($1,$2)`, [t, C]), '수락 안 된 친구 초대 거절', /not_friend/)
no(await run(A, `select public.invite_to_room($1,$2)`, [t, D]), '친구 아닌 사람 초대 거절', /not_friend/)
no(await run(D, `select public.invite_to_room($1,$2)`, [t, A]), '참여자 아닌 사람은 초대 못 함', /forbidden/)
const dm = (await run(A, `select public.open_direct($1) id`, [D])).rows[0].id
no(await run(A, `select public.invite_to_room($1,$2)`, [dm, B]), '개인 대화에는 초대 못 함', /forbidden/)
no(await run(null, `select public.invite_to_room($1,$2)`, [t, B]), '익명 실행 불가')

// 강퇴
ok(await run(D, `insert into public.thread_members(thread_id,member_id) values ($1,$2)`, [t, D]), '공개 그룹 스스로 참여')
no(await run(B, `select public.kick_member($1,$2)`, [t, D]), '방장 아니면 강퇴 못 함', /forbidden/)
no(await run(A, `select public.kick_member($1,$2)`, [t, A]), '방장 자기 강퇴 거절', /cannot_kick_self/)
ok(await run(A, `select public.kick_member($1,$2)`, [t, D]), '방장 강퇴')
assert.deepEqual(await members(t), [A, B], '강퇴된 사람 제외')
no(await run(D, `insert into public.thread_members(thread_id,member_id) values ($1,$2)`, [t, D]), '강퇴된 사람 스스로 재참여 거절')
no(await run(D, `insert into public.messages(thread_id,body) values ($1,'몰래')`, [t]), '강퇴 뒤 메시지 거절')
no(await run(A, `select public.kick_member($1,$2)`, [t, D]), '참여자 아님', /not_member/)
assert.equal((await run(D, `select * from public.room_bans`)).rows.length, 1, '강퇴된 본인은 자기 기록을 본다')
assert.equal((await run(B, `select * from public.room_bans`)).rows.length, 0, '다른 참여자는 강퇴 기록을 못 본다')
no(await run(A, `delete from public.room_bans`), '강퇴 기록 직접 삭제 불가')

// 강퇴된 사람 재초대: 방장만(강퇴 해제), 다른 참여자는 거절
ok(await run(D, `insert into public.friends(a_id,b_id) values ($1,$2)`, [D, B]), 'D→B 친구 요청')
ok(await run(B, `update public.friends set status='accepted' where a_id=$1 and b_id=$2`, [D, B]), 'B 수락')
no(await run(B, `select public.invite_to_room($1,$2)`, [t, D]), '방장 아닌 참여자는 강퇴된 사람 초대 못 함', /banned/)
ok(await run(A, `insert into public.friends(a_id,b_id) values ($1,$2)`, [A, D]), 'A→D 요청')
ok(await run(D, `update public.friends set status='accepted' where a_id=$1 and b_id=$2`, [A, D]), 'D 수락')
ok(await run(A, `select public.invite_to_room($1,$2)`, [t, D]), '방장 재초대')
assert.deepEqual(await members(t), [A, B, D], '재초대로 다시 참여')
assert.equal((await db.query(`select count(*)::int n from public.room_bans`)).rows[0].n, 0, '재초대로 강퇴 해제')

// 정지 회원은 초대·강퇴 못 함
await db.exec(`insert into public.member_suspensions(member_id, until, reason) values ('${A}', now() + interval '1 day', 'x')`)
no(await run(A, `select public.kick_member($1,$2)`, [t, B]), '정지 방장 강퇴 불가', /suspended/)
no(await run(A, `select public.invite_to_room($1,$2)`, [t, B]), '정지 회원 초대 불가')
await db.exec(`delete from public.member_suspensions where member_id = '${A}'`)

// 방장이 나가면 권한이 없어지고, 남은 사람 중 먼저 들어온 사람이 방장이 된다
ok(await run(A, `delete from public.thread_members where thread_id = $1 and member_id = $2`, [t, A]), '방장 나가기')
no(await run(A, `select public.kick_member($1,$2)`, [t, D]), '나간 방장은 강퇴 못 함', /forbidden/)
assert.equal((await db.query(`select created_by from public.threads where id = $1`, [t])).rows[0].created_by, B, '먼저 들어온 참여자가 방장 승계')
ok(await run(B, `select public.kick_member($1,$2)`, [t, D]), '새 방장 강퇴')
ok(await run(B, `delete from public.thread_members where thread_id = $1 and member_id = $2`, [t, B]), '마지막 참여자 나가기')
assert.equal((await db.query(`select created_by from public.threads where id = $1`, [t])).rows[0].created_by, null, '참여자 없으면 방장 비움')
console.log('room_members: PASS')
