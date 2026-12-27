// 방 중복 휴지통·Facebook 화면 글자 빼기 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const [OWN, ADM] = ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002']
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated; grant usage on schema auth to anon, authenticated;`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension', '20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location', '20261222000000_listing_applications', '20261226000000_staff_role']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${OWN}','o@x.com'),('${ADM}','a@x.com'); update public.profiles set role='admin' where id='${ADM}'`)

const mig = sql('../migrations/20261230000000_room_duplicates_and_fb_text.sql')
const pairs = [...mig.matchAll(/\('([0-9a-f-]{36})'(?:::uuid)?, '([0-9a-f-]{36})'/g)].map((m) => [m[1], m[2]])
assert.equal(pairs.length, 6); assert.equal(new Set(pairs.map((p) => p[0])).size, 6)
assert.ok(pairs.every(([d]) => !pairs.some(([, k]) => k === d)), '남기는 글을 숨기지 않는다')
const add = (id, text, { hidden = false, source = 'facebook' } = {}) => db.query(`insert into public.listings(id, kind, owner_id, title, description, hidden, attrs) values ($1,'room',$2,'방',$3,$4,$5)`, [id, OWN, text, hidden, source ? { source } : {}])
const get = async (id) => (await db.query(`select hidden, description, search_text, attrs from public.listings where id=$1`, [id])).rows[0]
const LOST = pairs[1][1] // 남길 글이 이미 숨겨진 쌍
for (const id of new Set(pairs.flat())) await add(id, 'Nhượng phòng', { hidden: id === LOST })
const X = (n) => `00000000-0000-4000-8000-00000000000${n}`
const HEAD = 'Nguyen Van Thu\n2일, 2일 전, 게시물 보기\n2026년 12월 25일 금요일 오후 12:28\n2일\n\u00a0\n·\n'
const TAIL = '\n번역 보기\n죄송합니다. 이 동영상을 재생하는 중 문제가 발생했습니다.\n더 알아보기'
await add(X(1), `${HEAD}대림동 반지하\nCọc 3tr`); await add(X(2), `Oneroom\nLiên hệ mình${TAIL}`); await add(X(3), 'Oneroom\nGiá: 2일\n·\nLiên hệ'); await add(X(4), `${HEAD}회원이 쓴 글`, { source: '' })

await db.exec(mig); await db.exec(mig) // 다시 적용해도 같은 결과
await db.exec(sql('./room_duplicates_and_fb_text_production_check.sql'))
for (const [dup, keep] of pairs) {
  const d = await get(dup)
  assert.equal(d.hidden, keep !== LOST, '남길 글이 공개 중일 때만 숨긴다'); assert.equal('trashed' in d.attrs, keep !== LOST)
  if (keep !== LOST) assert.equal((await get(keep)).hidden, false)
}
assert.equal((await get(X(1))).description, '대림동 반지하\nCọc 3tr', '글쓴이 이름·날짜 머리를 뺀다')
assert.doesNotMatch((await get(X(1))).search_text, /nguyen/, '검색 글자에서도 빠진다')
assert.match((await get(X(1))).attrs.source_text, /게시물 보기/, '수집 당시 원문은 보관')
assert.equal((await get(X(2))).description, 'Oneroom\nLiên hệ mình')
assert.equal((await get(X(3))).description, 'Oneroom\nGiá: 2일\n·\nLiên hệ', '보통 글은 그대로')
assert.match((await get(X(4))).description, /게시물 보기/, '수집 글이 아니면 그대로')
// 관리자가 휴지통에서 되살릴 수 있다
await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${ADM}', false)`)
await db.query(`select public.staff_restore_listing($1)`, [pairs[0][0]]); await db.exec('reset role')
const back = await get(pairs[0][0]); assert.equal(back.hidden, false); assert.ok(!('trashed' in back.attrs))
console.log('room_duplicates_and_fb_text OK')
