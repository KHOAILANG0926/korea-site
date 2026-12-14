// listing_ingest_indexes 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role;
`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(read(`${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location']) await db.exec(read(`${f}.sql`))
const before = (await db.query(`select count(*)::int n from pg_policies where tablename = 'listings'`)).rows[0].n
await db.exec(read('20261224000000_listing_ingest_indexes.sql'))
await db.exec(read('20261224000000_listing_ingest_indexes.sql')) // 다시 적용해도 오류 없음
await db.exec(readFileSync(new URL('./listing_ingest_indexes_production_check.sql', import.meta.url), 'utf8'))
assert.equal((await db.query(`select count(*)::int n from pg_policies where tablename = 'listings'`)).rows[0].n, before, '공고 표 권한 규칙 그대로')
// 등록 입구가 묻는 모양 그대로 색인을 쓸 수 있는지(작은 표라도 순차 읽기를 끄고 계획 확인)
await db.exec(`set enable_seqscan = off`)
const plan = async (sql) => (await db.query(`explain ${sql}`)).rows.map((r) => r['QUERY PLAN']).join('\n')
assert.match(await plan(`select attrs from public.listings where attrs->>'source_key' in ('work24:K1','work24:K2')`), /listings_source_key_idx/)
assert.match(await plan(`select attrs from public.listings where attrs->>'content_key' in ('a')`), /listings_content_key_idx/)
assert.match(await plan(`select lat, lng from public.listings where attrs->>'site_key' = '부산|강서구|미음국제4로|23' and lat is not null limit 1`), /listings_site_key_located_idx/)
assert.match(await plan(`select lat, lng from public.listings where address = '부산광역시 강서구 미음국제4로 23' and lat is not null limit 1`), /listings_address_located_idx/)
// 운영 확인 SQL은 색인이 빠지면 실패한다
await db.exec(`drop index public.listings_site_key_located_idx`)
await assert.rejects(db.exec(readFileSync(new URL('./listing_ingest_indexes_production_check.sql', import.meta.url), 'utf8')), /listings_site_key_located_idx/)
console.log('listing_ingest_indexes: 통과')
