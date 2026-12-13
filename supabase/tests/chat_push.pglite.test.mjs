// chat_push 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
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
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261217000000_message_translations', '20261218000000_message_extension', '20261220000000_chat_push']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(sql('./chat_push_production_check.sql'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${C}','c@x.com');`)
const as = async (role, uid, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const q = (role, uid, s, p = []) => as(role, uid, () => db.query(s, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const user = (uid, s, p) => q('authenticated', uid, s, p)
const srv = (s, p) => q('service_role', null, s, p)
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m) => assert.equal(r.ok, false, m)
const sub = (uid, n) => user(uid, `select public.save_push_subscription($1,$2,$3)`, [`https://push.example/${n}`, 'k'.repeat(40), 'a'.repeat(16)])

ok(await sub(B, 'b1'), 'B 구독 저장'); ok(await sub(C, 'c1'), 'C 구독 저장')
no(await q('anon', null, `select public.save_push_subscription('https://push.example/z','${'k'.repeat(40)}','${'a'.repeat(16)}')`), '익명 구독 거절')
no(await user(B, `select public.save_push_subscription('http://x','${'k'.repeat(40)}','${'a'.repeat(16)}')`), 'https 아닌 주소 거절')
no(await user(B, `insert into public.push_subscriptions(endpoint,member_id,p256dh,auth) values ('https://push.example/f','${C}','${'k'.repeat(40)}','${'a'.repeat(16)}')`), '직접 삽입(남의 이름) 거절')
assert.equal((await user(B, `select endpoint from public.push_subscriptions`)).rows.length, 1, '내 구독만 보인다')
const t = (await user(A, `select public.open_direct($1) id`, [B])).rows[0].id
const m1 = (await user(A, `insert into public.messages(thread_id,body) values ($1,'내일 9시에 와요') returning id`, [t])).rows[0].id
// 회원은 보내기 함수를 직접 못 부른다
no(await user(A, `select * from public.push_targets($1,$2)`, [m1, A]), '회원 직접 호출 거절')
no(await srv(`select * from public.push_targets($1,$2)`, [m1, B]), '보낸 사람이 아니면 거절')
const r1 = await srv(`select * from public.push_targets($1,$2)`, [m1, A]); ok(r1, '서버 보내기')
assert.deepEqual(r1.rows.map((r) => r.endpoint), ['https://push.example/b1'], '대화방 상대(B)의 구독만 — 대화방 밖 C 제외')
assert.equal(r1.rows[0].body, 'a: 내일 9시에 와요'); assert.equal(r1.rows[0].link, `/chat/${t}`)
assert.ok((await user(B, `select text from public.notices`)).rows.some((r) => r.text === 'a: 내일 9시에 와요'), '메인 알림과 같은 문구')
assert.equal((await srv(`select * from public.push_targets($1,$2)`, [m1, A])).rows.length, 0, '같은 메시지는 한 번만')
// 첨부는 종류만
const m2 = (await user(A, `insert into public.messages(thread_id,body,kind,meta) values ($1,'',$2,$3::jsonb) returning id`, [t, 'image', JSON.stringify({ path: `${t}/${A}/x.png` })])).rows[0].id
assert.equal((await srv(`select * from public.push_targets($1,$2)`, [m2, A])).rows[0].body, 'a: 사진을 보냈어요')
// 차단하면 보내지 않는다
ok(await user(B, `insert into public.blocks(blocker_id, blocked_id) values ($1,$2)`, [B, A]), 'B가 A 차단')
const m3 = await db.query(`insert into public.messages(thread_id,sender_id,body) values ($1,$2,'차단 뒤 글') returning id`, [t, A])
assert.equal((await srv(`select * from public.push_targets($1,$2)`, [m3.rows[0].id, A])).rows.length, 0, '차단한 사람에게 푸시 안 감')
// 같은 기기를 다른 회원이 쓰면 주소가 그 회원 것이 된다
ok(await user(C, `select public.save_push_subscription('https://push.example/b1','${'k'.repeat(40)}','${'a'.repeat(16)}')`), '기기 주인 바뀜')
assert.equal((await user(B, `select endpoint from public.push_subscriptions`)).rows.length, 0, '앞 회원의 구독에서 빠짐')
// 만료 구독 정리는 서버만
no(await user(C, `select public.push_drop('https://push.example/c1')`), '회원 직접 정리 거절')
ok(await srv(`select public.push_drop('https://push.example/c1')`), '서버 정리')
ok(await user(C, `delete from public.push_subscriptions where endpoint = 'https://push.example/b1'`), '내 구독 끄기')
console.log('chat_push: 통과')
