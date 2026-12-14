// search_intent(AI 검색 조건 저장 — 번역 저장 표 재사용) 마이그레이션 시험(PGlite, 운영 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role; grant usage on schema auth to anon, authenticated, service_role;`)
await db.exec(sql('../migrations/20261207000000_platform_core.sql'))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
await db.exec(sql('../migrations/20261219000100_translation_usage.sql'))
await db.exec(sql('../migrations/20261222000100_listing_translate_rates.sql'))
const H = 'b'.repeat(64)
await db.exec(`set role service_role`)
// 적용 전에는 'intent'를 받지 않는다(바뀐 것이 이 마이그레이션임을 확인)
await assert.rejects(db.query(`select public.claim_text_translation($1,'intent')`, [H]), /invalid/)
await db.exec(`reset role`)
await db.exec(sql('../migrations/20261223000000_search_intent.sql'))
await db.exec(sql('./search_intent_production_check.sql'))

const as = async (role, fn) => { await db.exec(`set role ${role}`); try { return await fn() } finally { await db.exec('reset role') } }
const q = (role, s, p = []) => as(role, () => db.query(s, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })))
const j = (r) => { assert.equal(r.ok, true, r.msg); return r.rows[0].j }

assert.equal((await q('anon', `select public.claim_text_translation($1,'intent') j`, [H])).ok, false, '익명은 신청 함수 실행 불가')
assert.equal((await q('authenticated', `select * from public.text_translations`)).ok, false, '회원은 저장 표 못 읽음')
const c1 = j(await q('service_role', `select public.claim_text_translation($1,'intent') j`, [H])); assert.equal(c1.status, 'claimed')
assert.equal(j(await q('service_role', `select public.claim_text_translation($1,'intent') j`, [H])).status, 'busy', '같은 검색어 동시 요청은 AI를 다시 부르지 않음')
const body = '{"kinds":["job"],"terms":{"ko":"부산 기숙사"}}'
assert.equal((await q('service_role', `select public.save_text_translation($1,'intent',$2,$3) ok`, [H, c1.claim_id, body])).rows[0].ok, true)
const c2 = j(await q('service_role', `select public.claim_text_translation($1,'intent') j`, [H]))
assert.deepEqual([c2.status, c2.body], ['done', body], '같은 검색어는 저장한 조건을 다시 씀')
assert.equal(j(await q('service_role', `select public.claim_text_translation($1,'vi') j`, [H])).status, 'claimed', '번역(vi)과 검색 조건(intent)은 따로')
assert.equal((await q('service_role', `select public.claim_text_translation($1,'xx') j`, [H])).ok, false, '정해진 값 밖은 거절')
console.log('search_intent pglite test passed')
