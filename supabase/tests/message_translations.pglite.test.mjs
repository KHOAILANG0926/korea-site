// message_translations 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mig = readFileSync(new URL('../migrations/20261207000000_platform_core.sql', import.meta.url), 'utf8')
const mig3 = readFileSync(new URL('../migrations/20261217000000_message_translations.sql', import.meta.url), 'utf8')
const mig2 = readFileSync(new URL('../migrations/20261209000000_listings_extension.sql', import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, C, ADM] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;
`)
await db.exec(mig)
await db.exec(mig2)
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values
 ('${A}','anh@example.com','{"full_name":"Anh"}'),('${B}','bora@example.com','{"nickname":"Bora"}'),('${C}','c@example.com','{}'),('${ADM}','admin@example.com','{}');
 update public.profiles set role='admin' where id='${ADM}';`)

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, sql, params = []) => as(uid, () => db.query(sql, params).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m) => assert.equal(r.ok, false, m)
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
await db.exec(mig3)
await db.exec(readFileSync(new URL('./message_translations_production_check.sql', import.meta.url), 'utf8'))

const t = (await run(A, `select public.open_direct($1) id`, [B])).rows[0].id
const mid = (await run(A, `insert into public.messages(thread_id,body,lang) values ($1,'안녕하세요','ko') returning id`, [t])).rows[0].id
const claim = async (u, l = 'vi') => (await run(u, `select public.claim_translation($1,$2) r`, [mid, l])).rows[0]?.r
assert.equal((await claim(B)).status, 'claimed', '첫 요청이 번역 담당')
assert.equal((await claim(A)).status, 'busy', '번역 중에는 다른 요청이 같은 번역을 부르지 않는다')
no(await run(C, `select public.claim_translation($1,'vi')`, [mid]), '참여자가 아니면 신청 거절')
no(await run(null, `select public.claim_translation($1,'vi')`, [mid]), '익명 거절')
no(await run(B, `select public.claim_translation($1,'fr')`, [mid]), '모르는 언어 거절')
no(await run(C, `select public.save_translation($1,'vi','Xin chào')`, [mid]), '참여자가 아니면 저장 거절')
no(await run(B, `select public.save_translation($1,'vi','  ')`, [mid]), '빈 번역 거절')
ok(await run(B, `select public.save_translation($1,'vi','Xin chào')`, [mid]), '번역 저장')
assert.deepEqual(await claim(A), { status: 'done', body: 'Xin chào' }, '저장된 번역은 다시 부르지 않고 그대로 쓴다')
ok(await run(A, `select public.save_translation($1,'vi','덮어쓰기')`, [mid]), '저장 호출은 오류 없이 지나가도')
assert.equal((await claim(B)).body, 'Xin chào', '이미 저장된 번역은 바뀌지 않는다')
assert.equal((await claim(A, 'en')).status, 'claimed', '다른 언어는 따로 번역')
// 30초 지난 신청은 다시 맡을 수 있다(번역이 중간에 끊긴 경우)
await db.exec(`update public.message_translations set claimed_at = now() - interval '31 seconds' where lang='en'`)
assert.equal((await claim(B, 'en')).status, 'claimed', '오래된 신청은 이어받는다')
// 읽기: 참여자만, 저장된 것만
assert.equal((await run(A, `select * from public.message_translations`)).rows.length, 1, '참여자는 저장된 번역을 읽음(대기 중 줄은 안 보임)')
assert.equal((await run(C, `select * from public.message_translations`)).rows.length, 0, '참여자가 아니면 못 읽음')
no(await run(A, `insert into public.message_translations(message_id,lang,body,done_at) values ($1,'ko','위조',now())`, [mid]), '직접 쓰기 거절')
no(await run(A, `update public.message_translations set body='위조'`), '직접 수정 거절')
console.log('message_translations 시험 통과')
