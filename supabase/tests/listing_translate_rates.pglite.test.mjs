// listing_translate_rates(공고 번역 저장·환율) 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, ADM] = [U(1), U(2)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role; grant usage on schema auth to anon, authenticated, service_role;`)
await db.exec(sql('../migrations/20261207000000_platform_core.sql'))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
await db.exec(sql('../migrations/20261218000100_listing_translate_rates.sql'))
await db.exec(sql('./listing_translate_rates_production_check.sql'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${ADM}','adm@x.com'); update public.profiles set role='admin' where id='${ADM}';`)

const as = async (role, uid, fn) => { await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (role, uid, q, p = []) => as(role, uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => { assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`); return r }
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const H = 'a'.repeat(64)

// ── 번역 저장·재사용 ──
no(await run('authenticated', A, `select public.claim_text_translation($1,'vi')`, [H]), '회원은 번역 함수 직접 실행 불가')
no(await run('anon', null, `select * from public.text_translations`), '익명은 번역 표 못 읽음')
no(await run('authenticated', A, `select * from public.text_translations`), '회원은 번역 표 직접 못 읽음')
const c1 = ok(await run('service_role', null, `select public.claim_text_translation($1,'vi') j`, [H]), '서버 신청').rows[0].j
assert.equal(c1.status, 'claimed')
assert.equal(ok(await run('service_role', null, `select public.claim_text_translation($1,'vi') j`, [H]), '같은 글 동시 신청').rows[0].j.status, 'busy', '번역 중이면 AI를 다시 부르지 않음')
assert.equal(ok(await run('service_role', null, `select public.save_text_translation($1,'vi',$2,'Kho hàng') ok`, [H, U(9)]), '틀린 신청 번호').rows[0].ok, false, '다른 신청은 저장 못 함')
assert.equal(ok(await run('service_role', null, `select public.save_text_translation($1,'vi',$2,'Kho hàng') ok`, [H, c1.claim_id]), '저장').rows[0].ok, true)
const c2 = ok(await run('service_role', null, `select public.claim_text_translation($1,'vi') j`, [H]), '다시 신청').rows[0].j
assert.deepEqual([c2.status, c2.body], ['done', 'Kho hàng'], '같은 글+같은 언어는 저장 결과를 다시 씀')
assert.equal(ok(await run('service_role', null, `select public.save_text_translation($1,'vi',$2,'바꿈') ok`, [H, c1.claim_id]), '덮어쓰기 시도').rows[0].ok, false, '저장된 번역은 바꾸지 않음')
assert.equal(ok(await run('service_role', null, `select public.claim_text_translation($1,'en') j`, [H]), '다른 언어').rows[0].j.status, 'claimed', '언어가 다르면 따로')
// 실패 뒤 풀기 → 바로 다시 신청 가능
const c3 = ok(await run('service_role', null, `select public.claim_text_translation($1,'ko') j`, [H]), 'ko 신청').rows[0].j
ok(await run('service_role', null, `select public.release_text_translation($1,'ko',$2)`, [H, c3.claim_id]), '실패 뒤 풀기')
assert.equal(ok(await run('service_role', null, `select public.claim_text_translation($1,'ko') j`, [H]), '다시').rows[0].j.status, 'claimed')
no(await run('service_role', null, `select public.claim_text_translation('xyz','vi')`), '해시 형식 검사', /invalid/)

// ── 환율 ──
no(await run('authenticated', A, `select public.admin_set_rate('KRW', 18.9, 'test')`), '일반 회원은 환율 못 정함', /forbidden/)
no(await run('authenticated', A, `insert into public.exchange_rates(currency, vnd_per_unit) values ('KRW', 1)`), '직접 쓰기 불가')
ok(await run('authenticated', ADM, `select public.admin_set_rate('krw', 18.9, 'Vietcombank 2026-12-13')`), '관리자는 정함')
ok(await run('authenticated', ADM, `select public.admin_set_rate('KRW', 19.1, 'Vietcombank 2026-12-14')`), '관리자는 바꿈')
assert.equal(Number(ok(await run('anon', null, `select vnd_per_unit from public.exchange_rates where currency='KRW'`), '익명 읽기').rows[0].vnd_per_unit), 19.1)
no(await run('authenticated', ADM, `select public.admin_set_rate('VND', 1, '')`), 'VND 자신은 환율 없음')
no(await run('authenticated', ADM, `select public.admin_set_rate('KRW', 0, '')`), '0 이하 거절')
console.log('listing_translate_rates: 시험 통과')
