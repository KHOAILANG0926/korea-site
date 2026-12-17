// staff_role(직원 권한) 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [OWN, A, STF, ADM] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated; grant usage on schema auth to anon, authenticated;`)
// 공고·신고·회원 권한에 닿는 앞선 마이그레이션(listing_applications 시험과 같은 순서)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location', '20261222000000_listing_applications']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${OWN}','o@x.com'),('${A}','a@x.com'),('${STF}','s@x.com'),('${ADM}','adm@x.com'); update public.profiles set role='admin' where id='${ADM}';`)
await db.exec(sql('../migrations/20261226000000_staff_role.sql'))
await db.exec(sql('./staff_role_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => { assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`); return r }
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const role = async (id) => (await db.query(`select role from public.profiles where id=$1`, [id])).rows[0].role
const row = async (id) => (await db.query(`select hidden, title, attrs from public.listings where id=$1`, [id])).rows[0]
const logs = async (action) => (await db.query(`select * from public.admin_actions where action=$1 order by created_at`, [action])).rows

// 권한 주기: 관리자만, staff 값 허용
no(await run(A, `select public.admin_set_role($1,'staff')`, [STF]), '일반 회원은 직원 지정 불가', /forbidden/)
ok(await run(ADM, `select public.admin_set_role($1,'staff')`, [STF]), '관리자가 직원 지정'); assert.equal(await role(STF), 'staff')
no(await run(STF, `select public.admin_set_role($1,'staff')`, [A]), '직원은 권한을 줄 수 없음', /forbidden/)
no(await run(STF, `select public.admin_suspend($1, now() + interval '1 day', 'x')`, [A]), '직원은 회원 정지 불가', /forbidden/)
assert.equal((await run(STF, `select * from public.admin_actions`)).rows.length, 0, '직원은 관리 기록을 못 봄(관리자만)')
no(await run(STF, `insert into public.admin_actions(action) values ('listing_edit')`), '직원도 관리 기록을 직접 못 씀')

// 공고: 남의 숨긴 공고 보기·고치기
const L = ok(await run(OWN, `insert into public.listings(kind, owner_id, title) values ('job',$1,'원래 제목') returning id`, [OWN]), '공고 등록').rows[0].id
await db.exec(`update public.listings set hidden = true where id='${L}'`)
assert.equal((await run(A, `select id from public.listings where id=$1`, [L])).rows.length, 0, '일반 회원은 숨긴 공고 못 봄')
assert.equal((await run(STF, `select id from public.listings where id=$1`, [L])).rows.length, 1, '직원은 숨긴 공고를 봄')
assert.equal((await run(A, `update public.listings set title='x' where id=$1 returning id`, [L])).rows.length, 0, '일반 회원은 남의 공고 못 고침')
ok(await run(STF, `update public.listings set title='직원이 고침', hidden=false where id=$1`, [L]), '직원은 남의 공고를 고침')
assert.equal((await row(L)).title, '직원이 고침')
const edits = await logs('listing_edit'); assert.equal(edits.length, 1, '직원 수정은 자동 기록'); assert.equal(edits[0].admin_id, STF); assert.equal(edits[0].listing_id, L)
assert.deepEqual(edits[0].detail.before, { title: '원래 제목', hidden: true }, '바뀐 칸의 이전 값'); assert.deepEqual(edits[0].detail.after, { title: '직원이 고침', hidden: false }, '바뀐 칸의 새 값')
ok(await run(OWN, `update public.listings set title='작성자가 고침' where id=$1`, [L]), '작성자 수정')
assert.equal((await logs('listing_edit')).length, 1, '작성자 본인 수정은 기록하지 않음')
await db.exec(`update public.listings set price='1' where id='${L}'`) // 수집기처럼 로그인 없는 쓰기
assert.equal((await logs('listing_edit')).length, 1, '로그인 없는 쓰기(수집기)는 기록하지 않음')
ok(await run(STF, `update public.listings set title=title where id=$1`, [L]), '아무것도 안 바뀐 저장')
assert.equal((await logs('listing_edit')).length, 1, '바뀐 것이 없으면 기록하지 않음')

// 휴지통: 숨김 + 기록, 줄은 남음, 되살리기
no(await run(A, `select public.staff_trash_listing($1,'스팸')`, [L]), '일반 회원은 휴지통 불가', /forbidden/)
no(await run(null, `select public.staff_trash_listing($1,'스팸')`, [L]), '익명은 실행 불가')
ok(await run(STF, `select public.staff_trash_listing($1,'중복 공고')`, [L]), '직원이 휴지통으로')
let r = await row(L); assert.equal(r.hidden, true, '휴지통 = 숨김'); assert.equal(r.attrs.trashed.reason, '중복 공고'); assert.equal(r.attrs.trashed.by, STF)
assert.equal((await db.query(`select count(*)::int n from public.listings where id=$1`, [L])).rows[0].n, 1, '줄은 지우지 않음')
const tr = await logs('listing_trash'); assert.equal(tr.length, 1, '휴지통 기록'); assert.equal(tr[0].detail.after['attrs.trashed'].reason, '중복 공고', '휴지통 사유가 이력에 남음'); assert.equal(tr[0].detail.before.hidden, false)
assert.equal((await logs('listing_edit')).length, 1, '휴지통은 수정 기록에 겹쳐 남지 않음')
assert.equal((await run(A, `select id from public.listings where id=$1`, [L])).rows.length, 0, '휴지통 공고는 사이트에 안 보임')
no(await run(STF, `delete from public.listings where id=$1 returning id`, [L]).then((x) => (x.ok && x.rows.length === 0 ? { ok: false } : x)), '직원도 실제 삭제는 못 함')
ok(await run(STF, `select public.staff_restore_listing($1)`, [L]), '되살리기')
r = await row(L); assert.equal(r.hidden, false, '휴지통 전 상태(공개)로 돌아옴'); assert.equal(r.attrs.trashed, undefined, '휴지통 표시 지움')
no(await run(STF, `select public.staff_restore_listing($1)`, [L]), '휴지통이 아닌 공고는 되살리기 거절', /not_trashed/)
assert.equal((await logs('listing_restore')).length, 1, '되살리기 기록')

// [독립 검증 지적] 함수를 거치지 않고 직접 UPDATE 로 다른 칸과 휴지통 표시를 함께 바꿔도 기록이 남는다(건너뛰는 길 없음)
ok(await run(STF, `update public.listings set title='몰래 고침', price='9', attrs = attrs || '{"trashed":{"reason":"직접"}}'::jsonb, hidden=true where id=$1`, [L]), '직원 직접 UPDATE(제목+휴지통 표시)')
let last = (await logs('listing_trash')).at(-1); assert.equal((await logs('listing_trash')).length, 2, '직접 UPDATE 휴지통도 기록')
assert.deepEqual([last.detail.after.title, last.detail.after.price, last.detail.after['attrs.trashed'].reason], ['몰래 고침', '9', '직접'], '같이 바꾼 칸도 전후 값으로 남음'); assert.equal(last.detail.before.title, '작성자가 고침')
ok(await run(STF, `update public.listings set title='또 고침', attrs = attrs - 'trashed', hidden=false where id=$1`, [L]), '직원 직접 UPDATE(제목+휴지통 표시 지움)')
last = (await logs('listing_restore')).at(-1); assert.equal((await logs('listing_restore')).length, 2, '직접 UPDATE 되살리기도 기록'); assert.equal(last.detail.after.title, '또 고침')

// 동시 수정: 읽은 updated_at 이 그대로일 때만 저장된다(남이 먼저 고치면 0줄 → 화면은 '다른 사람이 먼저 고침')
const v1 = (await db.query(`select updated_at::text v from public.listings where id=$1`, [L])).rows[0].v
assert.equal((await run(ADM, `update public.listings set price='관리자' where id=$1 and updated_at=$2::timestamptz returning id`, [L, v1])).rows.length, 1, '관리자 저장(읽은 버전 그대로)')
assert.equal((await run(STF, `update public.listings set price='직원' where id=$1 and updated_at=$2::timestamptz returning id`, [L, v1])).rows.length, 0, '직원의 늦은 저장은 덮어쓰지 않음')
assert.equal((await db.query(`select price from public.listings where id=$1`, [L])).rows[0].price, '관리자')
no(await run(STF, `update public.listings set updated_at = now() - interval '1 day' where id=$1`, [L]), '수정 시각은 직접 못 바꿈')

// 수집 원문 보관: 수집 글의 상세 내용을 처음 고칠 때 원문을 한 번 남기고, 그 뒤에는 누구도 못 바꿈
const C = (await db.query(`insert into public.listings(kind, owner_id, title, description, hidden, attrs) values ('job',$1,'수집 글','수집 원문 내용',true,'{"source":"work24","extracted":{"company":"가나다"}}') returning id`, [OWN])).rows[0].id
ok(await run(STF, `update public.listings set description='직원이 다듬음' where id=$1`, [C]), '직원이 수집 글 내용 수정')
assert.equal((await row(C)).attrs.source_text, '수집 원문 내용', '원문 보관')
ok(await run(STF, `update public.listings set description='두 번째', attrs = attrs || '{"source_text":"가짜"}'::jsonb where id=$1`, [C]), '원문 바꾸기 시도')
assert.equal((await row(C)).attrs.source_text, '수집 원문 내용', '보관한 원문은 그대로')
ok(await run(OWN, `update public.listings set attrs = '{}'::jsonb where id=$1`, [L]), '작성자가 원문 칸 없는 글 고침')
ok(await run(OWN, `update public.listings set attrs = '{"source_text":"x"}'::jsonb where id=$1`, [L]), '수집 글 아닌 데 원문 칸 넣기 시도')
assert.equal((await row(L)).attrs.source_text, undefined, '원문 보관 칸은 트리거만 씀')

// 일괄 처리: 직원 이상, 200건까지, 대상 상태가 아닌 줄은 건너뜀, 줄마다 기록
const ids = (await db.query(`insert into public.listings(kind, owner_id, title, hidden) select 'job', $1, '일괄 '||g, g % 2 = 0 from generate_series(1,6) g returning id`, [OWN])).rows.map((x) => x.id)
const bulk = (uid, act, list = ids) => run(uid, `select public.staff_bulk_listings($1::uuid[], $2, '정리') n`, [list, act])
no(await bulk(A, 'hide'), '일반 회원은 일괄 처리 불가', /forbidden/); no(await bulk(null, 'hide'), '익명 불가')
no(await bulk(STF, 'delete'), '정해진 처리만', /invalid_action/); no(await bulk(STF, 'hide', []), '빈 목록 거절', /invalid_ids/)
no(await run(STF, `select public.staff_bulk_listings(array(select gen_random_uuid() from generate_series(1,201)), 'hide')`), '200건 넘으면 거절', /invalid_ids/)
const before = (await logs('listing_edit')).length
assert.equal((await bulk(STF, 'hide')).rows[0].n, 3, '공개 3건만 숨김'); assert.equal((await logs('listing_edit')).length, before + 3, '처리한 줄마다 기록')
assert.equal((await bulk(STF, 'trash')).rows[0].n, 6, '6건 휴지통'); assert.equal((await bulk(STF, 'publish')).rows[0].n, 0, '휴지통 글은 일괄 공개되지 않음')
assert.equal((await bulk(STF, 'restore')).rows[0].n, 6, '6건 되살리기'); assert.equal((await db.query(`select count(*)::int n from public.listings where id = any($1::uuid[]) and hidden`, [ids])).rows[0].n, 6, '휴지통 전 상태(숨김)로')
assert.equal((await bulk(ADM, 'publish')).rows[0].n, 6, '관리자 일괄 공개')

// 검수 목록·대시보드 숫자: 직원 이상, 전체 DB 기준 서버 거르기·쪽 나누기
await db.exec(`update public.listings set hidden=true, attrs = coalesce(attrs,'{}') || '{"source":"work24","review":["no_price"]}' where id = any(array['${ids[0]}','${ids[1]}']::uuid[])`)
no(await run(A, `select public.admin_listings()`), '일반 회원은 검수 목록 불가', /forbidden/); no(await run(A, `select public.admin_listing_stats()`), '일반 회원은 숫자 불가', /forbidden/)
const page = async (...a) => ok(await run(STF, `select public.admin_listings($1,$2,$3,$4,$5,$6) j`, a), "검수 목록").rows[0].j
let pg = await page('', '', '', '', 3, 0); const all = (await db.query(`select count(*)::int n from public.listings`)).rows[0].n
assert.equal(pg.total, all, '전체 건수'); assert.equal(pg.rows.length, 3, '쪽 크기')
assert.equal((await page('', '', '', '', 3, 3)).rows[0].id !== pg.rows[0].id, true, '다음 쪽')
assert.equal((await page('hidden', 'no_price', 'work24', '', 50, 0)).total, 2, '상태·이유·수집원 거르기')
assert.equal((await page('', '', '', '일괄 1', 50, 0)).total, 1, '검색'); assert.ok('updated_at' in pg.rows[0], '버전 칸 포함')
const st = ok(await run(STF, `select public.admin_listing_stats() j`), "숫자").rows[0].j
assert.equal(st.public + st.hidden + st.trash, all, '상태별 합 = 전체'); assert.equal(st.reasons.no_price, 2); assert.equal(st.open_reports, 0)

// 신고: 직원이 보고 처리(처리 기록)
const R = ok(await run(A, `insert into public.reports(reporter_id, target_kind, target_id, reason) values ($1,'listing',$2,'사기') returning id`, [A, L]), '신고').rows[0].id
assert.equal((await run(STF, `select id from public.reports`)).rows.length, 1, '직원은 신고를 봄')
ok(await run(STF, `update public.reports set status='resolved' where id=$1`, [R]), '직원이 신고 처리')
assert.deepEqual((await logs('report_update'))[0].detail, { report_id: R, before: { status: 'open' }, after: { status: 'resolved' } }, '신고 처리 기록')

// 작업 이력 보기: 관리자만, 작업자 이름·대상 제목·전후 값
no(await run(STF, `select public.admin_action_log()`), '직원은 이력 보기 불가', /forbidden/)
const lg = (await run(ADM, `select public.admin_action_log(500, 0) j`)).rows[0].j
assert.equal(lg.total, (await db.query(`select count(*)::int n from public.admin_actions`)).rows[0].n)
const t1 = lg.rows.find((x) => x.action === 'listing_trash' && x.detail.after.title === '몰래 고침'); assert.equal(t1.actor_id, STF); assert.ok(t1.at); assert.equal(t1.listing_title, (await row(L)).title)

// 직원 권한 회수 뒤에는 아무것도 못 함
ok(await run(ADM, `select public.admin_set_role($1,'user')`, [STF]), '직원 해제')
no(await run(STF, `select public.staff_trash_listing($1,'x')`, [L]), '해제 뒤 휴지통 불가', /forbidden/)
console.log('staff_role 시험 통과')
