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
await db.exec(sql('../migrations/20261219000100_translation_usage.sql')) // 기존 번역 사용량 집계(월 예산이 읽음)
await db.exec(sql('../migrations/20261222000100_listing_translate_rates.sql'))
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

// ── 환율(서버가 하루 한 번 저장 — 회원·관리자 직접 입력 없음) ──
no(await run('authenticated', ADM, `select public.save_exchange_rates('{"KRW":18.9}'::jsonb, 'x')`), '관리자도 직접 못 넣음(서버 전용)')
no(await run('anon', null, `select public.save_exchange_rates('{"KRW":18.9}'::jsonb, 'x')`), '익명 불가')
no(await run('authenticated', A, `insert into public.exchange_rates(currency, vnd_per_unit) values ('KRW', 1)`), '직접 쓰기 불가')
assert.equal(ok(await run('service_role', null, `select public.save_exchange_rates('{"KRW":18.9,"USD":26000}'::jsonb, 'ExchangeRate-API 2026-12-13') n`), '서버 저장').rows[0].n, 2)
ok(await run('service_role', null, `select public.save_exchange_rates('{"KRW":19.1}'::jsonb, 'ExchangeRate-API 2026-12-14')`), '다음 날 갱신')
assert.equal(Number(ok(await run('anon', null, `select vnd_per_unit from public.exchange_rates where currency='KRW'`), '익명 읽기').rows[0].vnd_per_unit), 19.1)
no(await run('service_role', null, `select public.save_exchange_rates('{"VND":1}'::jsonb, '')`), 'VND 자신은 환율 없음')
no(await run('service_role', null, `select public.save_exchange_rates('{"KRW":0}'::jsonb, '')`), '0 이하 거절')
no(await run('service_role', null, `select public.save_exchange_rates('{"KRW":20,"USD":-1}'::jsonb, '')`), '하나라도 이상하면 전체 취소')
assert.equal(Number(ok(await run('anon', null, `select vnd_per_unit from public.exchange_rates where currency='KRW'`), '취소 확인').rows[0].vnd_per_unit), 19.1)

// ── AI 월 예산($100 = 100,000,000 micro-USD) — 이번 달 사용액 = 기존 사용량 집계(메신저·공고) + 기록 전 잡아 둔 금액 ──
no(await run('authenticated', A, `select public.ai_budget_reserve('listing', 10)`), '회원은 예산 함수 못 부름')
no(await run('anon', null, `select * from public.ai_budget_holds`), '익명은 예산 표 못 읽음')
const used = async () => Number(ok(await run('service_role', null, `select public.ai_budget_month_used() u`), '사용액').rows[0].u)
const reserve = async (m) => ok(await run('service_role', null, `select public.ai_budget_reserve('listing', $1) id`, [m]), '잡기').rows[0].id
ok(await run('service_role', null, `select public.record_translation_usage('claude-haiku-5-5', 'ai', 100, 50, 40, 10)`), '메신저 번역 기록 $40')
assert.equal(await used(), 40000000, '메신저가 기록한 비용이 월 사용액에 들어감')
const h1 = await reserve(50000000); assert.ok(h1, '한도 안이면 잡힘')
assert.equal(await reserve(20000000), null, '기록 전 잡아 둔 금액까지 합쳐 한도를 넘으면 거절')
ok(await run('service_role', null, `select public.record_translation_usage('claude-haiku-5-5', 'ai', 100, 50, 5, 10)`), '실제 사용 $5 기록')
ok(await run('service_role', null, `select public.ai_budget_settle($1, true)`, [h1]), '기록 뒤 잡은 금액 0')
assert.equal(await used(), 45000000)
const h2 = await reserve(10000000); ok(await run('service_role', null, `select public.ai_budget_settle($1, false)`, [h2]), '결과 모름')
assert.equal(await used(), 55000000, '결과를 모르면 잡은 금액을 그대로 셈(보수적)')
ok(await run('service_role', null, `select public.ai_budget_settle($1, true)`, [h2]), '이미 정산된 것은 다시 바꾸지 않음')
assert.equal(await used(), 55000000)
assert.ok(await reserve(45000000), '정확히 한도까지'); assert.equal(await reserve(1), null, '한도 도달')
await db.exec(`update public.translation_usage_daily set day = day - 40`) // 지난달 기록은 이번 달 사용액에 안 들어감
assert.equal(await used(), 55000000, '지난달 집계 제외')

// ── 요청 횟수(분·하루) ──
no(await run('anon', null, `select public.translate_request_hit('i:abcdef0123', 2, 3)`), '익명은 횟수 함수 못 부름')
const hit = async (k) => ok(await run('service_role', null, `select public.translate_request_hit($1, 2, 3) b`, [k]), '횟수').rows[0].b
assert.deepEqual([await hit('i:abcdef0123'), await hit('i:abcdef0123'), await hit('i:abcdef0123')], [true, true, false], '분당 한도')
assert.equal(await hit('u:' + A), true, '다른 요청자는 따로')
no(await run('service_role', null, `select public.translate_request_hit('1.2.3.4', 2, 3)`), '원래 IP 같은 값은 저장 못 함(해시만)')
console.log('listing_translate_rates: 시험 통과')
