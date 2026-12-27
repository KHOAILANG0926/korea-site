// plaza_room 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, C] = [U(1), U(2), U(3)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role;
`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261217000000_message_translations', '20261218000000_message_extension', '20261219000000_room_members', '20261220000000_chat_push', '20261229000000_plaza_room']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(sql('./plaza_room_production_check.sql'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${C}','c@x.com');`)
const as = async (role, uid, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const q = (role, uid, s, p = []) => as(role, uid, () => db.query(s, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const user = (uid, s, p) => q('authenticated', uid, s, p)
const srv = (s, p) => q('service_role', null, s, p)
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m) => assert.equal(r.ok, false, m)
const sub = (uid, n) => user(uid, `select public.save_push_subscription($1,$2,$3)`, [`https://push.example/${n}`, 'k'.repeat(40), 'a'.repeat(16)])

const P = '00000000-0000-4000-8000-000000000b05'
const join = (uid) => user(uid, `insert into public.thread_members(thread_id,member_id) values ($1,$2) on conflict do nothing`, [P, uid])
const say = (uid, t, b) => user(uid, `insert into public.messages(thread_id,body) values ($1,$2) returning id`, [t, b])
ok(await sub(B, 'b1'), 'B 구독')
no(await say(A, P, '안녕'), '들어가기 전에는 못 쓴다')
no(await q('anon', null, `insert into public.thread_members(thread_id,member_id) values ('${P}','${A}')`), '비회원은 못 들어간다')
ok(await join(A), 'A 들어가기'); ok(await join(A), '두 번 눌러도 그대로'); ok(await join(B), 'B 들어가기')
const m = await say(A, P, '안녕'); ok(m, 'A 글')
assert.equal((await user(B, `select body from public.messages where thread_id = $1`, [P])).rows[0].body, '안녕', '들어온 사람은 글이 보인다')
assert.equal((await user(C, `select body from public.messages where thread_id = $1`, [P])).rows.length, 0, '안 들어온 사람은 못 본다')
assert.equal((await user(B, `select * from public.notices`)).rows.length, 0, '글마다 알림을 보내지 않는다')
assert.equal((await srv(`select * from public.push_targets($1,$2)`, [m.rows[0].id, A])).rows.length, 0, '푸시도 보내지 않는다')
no(await user(A, `select public.kick_member($1,$2)`, [P, B]), '방장이 없어 아무도 내보낼 수 없다')
ok(await user(A, `delete from public.thread_members where thread_id = $1 and member_id = $2`, [P, A]), '나가기')
assert.equal((await db.query(`select created_by from public.threads where id = $1`, [P])).rows[0].created_by, null, '나가도 방장이 생기지 않는다')
// 다른 대화방 알림은 그대로
const d = (await user(A, `select public.open_direct($1) id`, [B])).rows[0].id; const m2 = await say(A, d, '개인 글')
assert.equal((await user(B, `select * from public.notices`)).rows.length, 1, '1:1 대화 알림은 그대로')
assert.equal((await srv(`select * from public.push_targets($1,$2)`, [m2.rows[0].id, A])).rows.length, 1, '1:1 대화 푸시는 그대로')
console.log('plaza_room: PASS')
