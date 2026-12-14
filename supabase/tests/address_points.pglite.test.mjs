// address_points 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')
const check = () => db.exec(readFileSync(new URL('./address_points_production_check.sql', import.meta.url), 'utf8'))
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; -- 실제 Supabase처럼 서버 열쇠는 RLS를 건너뜀
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated, service_role;
`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(read(`${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location', '20261224000000_listing_ingest_indexes']) await db.exec(read(`${f}.sql`))
const BOT = '00000000-0000-0000-0000-0000000000b0'
await db.exec(`insert into auth.users(id,email) values ('${BOT}','bot@x.com')`)
const add = (title, address, lat, lng, attrs, at) => db.query(`insert into public.listings(kind, owner_id, title, address, lat, lng, attrs, created_at) values ('job',$1,$2,$3,$4,$5,$6,$7)`, [BOT, title, address, lat, lng, attrs, at])
await add('먼저 확인', '부산광역시 강서구 미음국제4로 23', 35.1, 128.8, { geo: 'search', site_key: '부산|강서구|미음국제4로|23' }, '2026-12-01')
await add('같은 건물 나중', '부산광역시 강서구 미음국제4로 23, 2층', 35.2, 128.9, { geo: 'reused', site_key: '부산|강서구|미음국제4로|23' }, '2026-12-05')
await add('도로명 아님', '경기도 화성시 어딘가 공단', 37.1, 127.1, { geo: 'search' }, '2026-12-02')
await add('회원이 찍은 핀(수집 위치 확인 아님)', '서울 중구 세종대로 110', 37.5, 127.0, {}, '2026-12-02')
await add('좌표 없음', '인천 남동구 남동대로 123', null, null, { review: ['location_not_found'] }, '2026-12-02')

await db.exec(read('20261225000000_address_points.sql'))
await db.exec(read('20261225000000_address_points.sql')) // 다시 적용해도 오류·중복 없음
await check()
const pts = (await db.query(`select key, lat, source, found_at::date::text d, history from public.address_points order by key`)).rows
assert.deepEqual(pts.map(({ key, lat, source, d }) => ({ key, lat, source, d })), [
  { key: '@경기도 화성시 어딘가 공단', lat: 37.1, source: 'google', d: '2026-12-02' },
  { key: '부산|강서구|미음국제4로|23', lat: 35.1, source: 'google', d: '2026-12-01' }, // 같은 건물은 먼저 확인된 좌표 하나
], '처음 채우기: 수집 입구가 확인한 좌표만, 최초 출처 google·찾은 시각 = 공고 등록 시각')
const first = (await db.query(`select id from public.listings where title = '먼저 확인'`)).rows[0].id
assert.deepEqual(pts[1].history.map((h) => [h.event, h.by, h.listing_id ?? null]), [['found', 'google', first], ['imported', 'migration:20261225000000_address_points', null]], '이력: Google이 찾음(근거 공고) → 주소 DB로 옮김')

// 권한: 서버(service_role)만 읽기·쓰기, 회원·비회원은 못 읽음, 지우기·고치기 없음
const as = async (role, sql) => { await db.exec(`set role ${role}`); try { return await db.query(sql) } finally { await db.exec('reset role') } }
for (const r of ['anon', 'authenticated']) await assert.rejects(as(r, `select * from public.address_points`), /permission denied/, `${r} 읽기 차단`)
await as('service_role', `insert into public.address_points(key, lat, lng, source, history, address) values ('서울|중구|세종대로|110', 37.56, 126.97, 'kakao', '[{"event":"found","by":"kakao"}]', '서울 중구 세종대로 110') on conflict (key) do nothing`)
assert.equal((await as('service_role', `select count(*)::int n from public.address_points`)).rows[0].n, 3)
await assert.rejects(as('service_role', `delete from public.address_points`), /permission denied/, '지우는 경로 없음')
for (const src of ['listing', 'own', 'guess']) await assert.rejects(db.exec(`insert into public.address_points(key, lat, lng, source, history, address) values ('x|y|${src}', 1, 1, '${src}', '[{"event":"found"}]', 'a')`), /check/, `출처는 처음 준 곳(kakao·google)만 — '${src}' 불가`)
await assert.rejects(db.exec(`insert into public.address_points(key, lat, lng, source, address) values ('x|y|nohist', 1, 1, 'google', 'a')`), /check/, '확인 이력 없이 넣을 수 없음')

// 운영 확인 SQL은 옮긴 공고 좌표의 출처가 google이 아니게 바뀌면 실패한다(옮겼다고 다른 출처로 분류하지 않음)
await db.exec(`update public.address_points set source = 'kakao' where key = '부산|강서구|미음국제4로|23'`)
await assert.rejects(check(), /옮긴 공고 좌표의 출처가 google이 아님/)
await db.exec(`update public.address_points set source = 'google' where key = '부산|강서구|미음국제4로|23'`)
await check()
// 운영 확인 SQL은 공개가 열리면 실패한다
await db.exec(`grant select on public.address_points to anon`)
await assert.rejects(check(), /회원·비회원이 읽을 수 있음/)
console.log('address_points: 통과')
