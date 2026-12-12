// message_translations 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mig = readFileSync(new URL('../migrations/20261207000000_platform_core.sql', import.meta.url), 'utf8')
const mig4 = readFileSync(new URL('../migrations/20261210000000_member_admin.sql', import.meta.url), 'utf8')
const mig5 = readFileSync(new URL('../migrations/20261211000000_member_admin_grants.sql', import.meta.url), 'utf8')
const mig3 = readFileSync(new URL('../migrations/20261217000000_message_translations.sql', import.meta.url), 'utf8')
const mig2 = readFileSync(new URL('../migrations/20261209000000_listings_extension.sql', import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, C, ADM] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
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
await db.exec(mig4); await db.exec(mig5); await db.exec(mig3)
await db.exec(readFileSync(new URL('./message_translations_production_check.sql', import.meta.url), 'utf8'))

const t = (await run(A, `select public.open_direct($1) id`, [B])).rows[0].id
const mid = (await run(A, `insert into public.messages(thread_id,body,lang) values ($1,'안녕하세요','ko') returning id`, [t])).rows[0].id
// 번역 서버(service_role)만 두 함수를 실행한다
const srv = async (q, p = []) => { await db.exec('set role service_role'); try { return await db.query(q, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })) } finally { await db.exec('reset role') } }
const claim = async (uid, l = 'vi') => { const r = await srv(`select public.claim_translation($1,$2,$3) r`, [mid, l, uid]); return r.ok ? r.rows[0].r : r }
const save = async (l, cid, b) => (await srv(`select public.save_translation($1,$2,$3,$4) r`, [mid, l, cid, b]))
// 회원·익명은 직접 부를 수 없다(번역문 위조·신청 가로채기 차단)
no(await run(A, `select public.claim_translation($1,'vi',$2)`, [mid, A]), '회원이 claim 직접 호출 거절')
no(await run(B, `select public.save_translation($1,'vi',gen_random_uuid(),'위조')`, [mid]), '회원이 save 직접 호출 거절')
no(await run(null, `select public.claim_translation($1,'vi',$2)`, [mid, A]), '익명 거절')
// 서버가 넘긴 회원 번호도 참여자여야 한다
assert.equal((await srv(`select public.claim_translation($1,'vi',$2) r`, [mid, C])).ok, false, '참여자가 아닌 uid는 거절')
assert.equal((await srv(`select public.claim_translation($1,'fr',$2) r`, [mid, A])).ok, false, '모르는 언어 거절')
await db.exec(`insert into public.member_suspensions(member_id, until) values ('${B}', now() + interval '1 day')`)
assert.equal((await srv(`select public.claim_translation($1,'vi',$2) r`, [mid, B])).ok, false, '정지 회원은 번역 신청 불가')
await db.exec(`delete from public.member_suspensions where member_id = '${B}'`)
const c1 = await claim(B); assert.equal(c1.status, 'claimed', '첫 요청이 번역 담당'); assert.equal(c1.text, '안녕하세요', '번역 대상은 DB의 메시지 본문')
no(await run(B, `select public.release_translation($1,'vi',$2)`, [mid, c1.claim_id]), '회원은 해제 직접 호출 불가')
assert.equal((await srv(`select public.release_translation($1,'vi',$2)`, [mid, '00000000-0000-0000-0000-0000000000ff'])).ok, true); assert.equal((await claim(A)).status, 'busy', '신청 번호가 다르면 해제되지 않는다')
await srv(`select public.release_translation($1,'vi',$2)`, [mid, c1.claim_id]); const c1b = await claim(A); assert.equal(c1b.status, 'claimed', '실패 뒤 해제하면 바로 다시 시도할 수 있다')
await srv(`select public.release_translation($1,'vi',$2)`, [mid, c1b.claim_id]); const c1c = await claim(B); c1.claim_id = c1c.claim_id
assert.equal((await claim(A)).status, 'busy', '번역 중에는 같은 번역을 다시 부르지 않는다')
assert.equal((await save('vi', '00000000-0000-0000-0000-0000000000ff', '위조')).rows[0].r, false, '신청 번호가 다르면 저장 안 됨')
assert.equal((await save('vi', c1.claim_id, '  ')).ok, false, '빈 번역 거절')
// 120초가 지나 이어받으면 옛 신청은 저장할 수 없다(옛 요청이 늦게 끝나도 덮어쓰지 못함)
await db.exec(`update public.message_translations set claimed_at = now() - interval '119 seconds'`)
assert.equal((await claim(A)).status, 'busy', '119초까지는 이어받지 않는다(AI 중복 호출 없음)')
await db.exec(`update public.message_translations set claimed_at = now() - interval '121 seconds'`)
const c2 = await claim(A); assert.equal(c2.status, 'claimed', '120초 뒤에는 이어받는다')
assert.equal((await save('vi', c1.claim_id, '옛 요청')).rows[0].r, false, '이어받기로 무효가 된 옛 신청은 저장 불가')
assert.equal((await save('vi', c2.claim_id, 'Xin chào')).rows[0].r, true, '현재 신청으로 저장')
assert.deepEqual(await claim(B), { status: 'done', body: 'Xin chào' }, '저장된 번역은 다시 부르지 않고 그대로 쓴다')
assert.equal((await save('vi', c2.claim_id, '덮어쓰기')).rows[0].r, false, '저장된 번역은 바뀌지 않는다')
assert.equal((await claim(A, 'en')).status, 'claimed', '다른 언어는 따로 번역')
// 읽기: 참여자만, 저장된 것만
assert.equal((await run(A, `select * from public.message_translations`)).rows.length, 1, '참여자는 저장된 번역만 읽음')
assert.equal((await run(C, `select * from public.message_translations`)).rows.length, 0, '참여자가 아니면 못 읽음')
no(await run(A, `insert into public.message_translations(message_id,lang,body,done_at) values ($1,'ko','위조',now())`, [mid]), '직접 쓰기 거절')
no(await run(A, `update public.message_translations set body='위조'`), '직접 수정 거절')
console.log('message_translations 시험 통과')
