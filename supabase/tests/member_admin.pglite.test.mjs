// member_admin 마이그레이션 시험(PGlite): 기존 마이그레이션 위에 member_admin을 얹어 권한·정지 규칙을 확인한다.
// 실행: npm run test:db  (운영·클라우드 DB 접속 없음)
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, ADM, ADM2] = [U(1), U(2), U(4), U(5)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;`)
await db.exec(sql('../migrations/20261207000000_platform_core.sql')); await db.exec(sql('../migrations/20261209000000_listings_extension.sql'))
// 실제 Supabase처럼 새 표에 로그인·익명 역할의 모든 권한이 기본으로 붙는 상황을 재현
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
await db.exec(sql('../migrations/20261210000000_member_admin.sql'))
await db.exec(sql('../migrations/20261211000000_member_admin_grants.sql'))
await db.exec(sql('../migrations/20261212000000_member_signup.sql'))
await db.exec(sql('../migrations/20261213000000_member_account.sql'))
await db.exec(sql('../migrations/20261214000000_listing_search.sql'))
await db.exec(sql('../migrations/20261215000000_listing_location.sql'))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${ADM}','adm@x.com'),('${ADM2}','adm2@x.com'); update public.profiles set role='admin' where id in ('${ADM}','${ADM2}');`)
await db.exec(sql('./member_admin_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec('reset role') } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const role = async (id) => (await db.query(`select role from public.profiles where id=$1`, [id])).rows[0].role

// 권한 변경
no(await run(A, `select public.admin_set_role($1,'admin')`, [B]), '일반 회원은 권한 변경 불가', /forbidden/)
no(await run(null, `select public.admin_set_role($1,'admin')`, [B]), '익명은 실행 자체 불가')
ok(await run(ADM, `select public.admin_set_role($1,'admin')`, [B]), '관리자는 권한 부여'); assert.equal(await role(B), 'admin')
no(await run(ADM, `select public.admin_set_role($1,'user')`, [ADM]), '자기 자신은 못 바꿈', /self/)
no(await run(ADM, `select public.admin_set_role($1,'boss')`, [A]), '모르는 권한 거절', /invalid_role/)
ok(await run(ADM, `select public.admin_set_role($1,'user')`, [B]), '권한 회수'); assert.equal(await role(B), 'user')

// 정지
const future = `now() + interval '1 day'`
no(await run(A, `select public.admin_suspend($1, ${future}, 'x')`, [B]), '일반 회원은 정지 불가', /forbidden/)
no(await run(ADM, `select public.admin_suspend($1, ${future}, 'x')`, [ADM2]), '관리자는 정지 불가', /forbidden/)
no(await run(ADM, `select public.admin_suspend($1, now() - interval '1 day', 'x')`, [A]), '과거 시각 거절', /invalid_until/)
ok(await run(ADM, `select public.admin_suspend($1, ${future}, '스팸')`, [A]), '정지')
assert.equal((await run(B, `select * from public.member_suspensions`)).rows.length, 0, '남의 정지 기록은 안 보임')
assert.equal((await run(A, `select * from public.member_suspensions`)).rows.length, 1, '본인 정지 기록은 보임')
assert.equal((await run(ADM, `select * from public.member_suspensions`)).rows.length, 1, '관리자는 봄')
no(await run(A, `insert into public.listings(kind,title) values ('job','x')`), '정지 회원은 글 등록 불가')
ok(await run(B, `insert into public.listings(kind,title) values ('job','x')`), '다른 회원은 등록 가능')
no(await run(A, `insert into public.friends(b_id) values ($1)`, [B]), '정지 회원은 친구 요청 불가')
ok(await run(A, `update public.profiles set bio='읽기·내 정보 수정은 가능' where id=$1`, [A]), '정지 중에도 내 정보 수정')
const th = (await run(B, `select public.open_direct($1)`, [A])); ok(th, '대화 열기'); const tid = th.rows[0].open_direct
no(await run(A, `insert into public.messages(thread_id,body) values ($1,'hi')`, [tid]), '정지 회원은 메시지 불가')
ok(await run(B, `insert into public.messages(thread_id,body) values ($1,'hi')`, [tid]), '상대는 보낼 수 있음')
no(await run(A, `select public.is_suspended($1)`, [B]), '남의 정지 여부는 물어볼 수 없다(인자 없는 함수)')
// 해제
ok(await run(ADM, `select public.admin_suspend($1, null)`, [A]), '해제')
ok(await run(A, `insert into public.listings(kind,title) values ('job','y')`), '해제 뒤 등록 가능')
// 기록
const log = await run(ADM, `select action from public.admin_actions order by created_at`)
assert.ok(log.rows.length === 4 && log.rows.some((r) => r.action === 'suspend') && log.rows.some((r) => r.action === 'unsuspend'), '관리 기록')
assert.equal((await run(A, `select * from public.admin_actions`)).rows.length, 0, '일반 회원은 관리 기록을 못 봄')
no(await run(ADM, `insert into public.admin_actions(action) values ('set_role')`), '관리자도 기록을 직접 쓰지 못함(함수로만)')
// 회원가입 정보(20261212): 가입 메타데이터가 프로필에 들어가고, 형식이 틀리면 기본값, 본인만 고치되 권한(role)은 못 바꾼다
const [S1, S2, S3] = [U(6), U(7), U(8)]
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values
 ('${S1}','s1@x.com','{"nickname":"하나","country":"vn","language":"vi","nationality":"kr","phone":"+82 10 1234 5678","terms":"true"}'),
 ('${S2}','s2@x.com','{"full_name":"Google User","picture":"https://x.test/p.png","country":"ZZZZ","language":"xx"}'),
 ('${S3}','s3@x.com','{}')`)
const prof = async (id) => (await db.query(`select * from public.profiles where id=$1`, [id])).rows[0]
let p1 = await prof(S1); assert.deepEqual([p1.nickname, p1.country, p1.language, p1.nationality, p1.phone], ['하나', 'VN', 'vi', 'KR', '+82 10 1234 5678']); assert.ok(p1.terms_accepted_at, '약관 동의 시각')
let p2 = await prof(S2); assert.deepEqual([p2.nickname, p2.country, p2.language, p2.avatar_url, p2.terms_accepted_at], ['Google User', 'KR', 'ko', 'https://x.test/p.png', null]) // Google: 약관은 첫 로그인 때
assert.equal((await prof(S3)).nickname, 's3')
ok(await run(S2, `update public.profiles set terms_accepted_at=now(), phone='010', nationality='VN', avatar_url='https://x.test/a.png' where id=$1`, [S2]), '본인 가입 정보 수정')
assert.ok((await prof(S2)).terms_accepted_at)
no(await run(S2, `update public.profiles set role='admin' where id=$1`, [S2]), '권한은 못 바꿈')
no(await run(S2, `update public.profiles set phone='x' where id=$1`, [S1]).then((r) => (r.ok && r.n === 0 ? { ok: false, msg: 'blocked' } : r)), '남의 정보 수정 불가')
no(await run(S2, `update public.profiles set nationality='K' where id=$1`, [S2]), '국적 형식 검사')
// 계정 관리(20261213): 마케팅 동의 기본 거부·가입 때 동의 반영, 본인 삭제(연결 자료 함께 삭제), 익명·마지막 관리자는 삭제 불가
const [D1, D2] = [U(9), '00000000-0000-0000-0000-0000000000a1']
await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values ('${D1}','d1@x.com','{"marketing":"true"}'),('${D2}','d2@x.com','{}')`)
assert.equal((await prof(D1)).marketing_opt_in, true); assert.equal((await prof(D2)).marketing_opt_in, false)
ok(await run(D2, `update public.profiles set marketing_opt_in=true where id=$1`, [D2]), '본인 마케팅 동의 변경')
no(await run(null, `select public.delete_my_account()`), '익명은 계정 삭제 불가')
ok(await run(D2, `insert into public.listings(kind,title) values ('job','삭제될 글')`), '삭제 전 등록물')
ok(await run(D2, `select public.delete_my_account()`), '본인 계정 삭제')
assert.equal((await db.query(`select count(*)::int n from public.profiles where id=$1`, [D2])).rows[0].n, 0, '프로필 삭제')
assert.equal((await db.query(`select count(*)::int n from public.listings where owner_id=$1`, [D2])).rows[0].n, 0, '등록물 함께 삭제')
assert.equal((await db.query(`select count(*)::int n from auth.users where id=$1`, [D2])).rows[0].n, 0, '로그인 계정 삭제')
await db.exec(`update public.profiles set role='user' where id in ('${ADM2}')`)
no(await run(ADM, `select public.delete_my_account()`), '마지막 관리자는 삭제 불가', /last_admin/)
console.log('member_admin pglite test passed')

// 등록물 검색 칸: 성조·대소문자 무시, 수정하면 갱신
{
  const sid = (await db.query(`insert into public.listings(owner_id, kind, title, description, price, city) values ($1,'job','Nhân viên Bán Hàng','Làm ở cửa hàng','10tr','Hà Nội') returning id`, [A])).rows[0].id
  {
    const hit = async (w) => (await db.query(`select 1 from public.listings where id=$1 and search_text like '%'||public.fold_text($2)||'%'`, [sid, w])).rows.length
    assert.equal(await hit('ha noi'), 1, '성조 없이 검색'); assert.equal(await hit('BAN HANG'), 1); assert.equal(await hit('seoul'), 0)
    await db.query(`update public.listings set city='Seoul' where id=$1`, [sid]); assert.equal(await hit('seoul'), 1, '수정 뒤 갱신')
  }
}

// 등록물 위치: 좌표는 짝·범위를 지켜야 한다
{
  const ins = (lat, lng) => db.query(`insert into public.listings(owner_id, kind, title, lat, lng) values ($1,'job','loc',$2,$3)`, [A, lat, lng]).then(() => true, () => false)
  assert.equal(await ins(37.5, 127), true, '좌표 둘 다 있으면 저장'); assert.equal(await ins(null, null), true, '좌표 없이도 저장')
  assert.equal(await ins(37.5, null), false, '위도만 있으면 거절'); assert.equal(await ins(91, 127), false, '범위 밖 위도 거절'); assert.equal(await ins(10, 181), false, '범위 밖 경도 거절')
}

// 첫 관리자 지정(20261216): 지정한 프로필이 없으면 전체 취소, 있으면 그 프로필만 관리자로 올리고 기록을 남긴다
{
  const first = sql('../migrations/20261216000000_first_admin.sql')
  const FIRST = first.match(/uuid := '([0-9a-f-]{36})'/)[1]
  const roles = async () => (await db.query(`select id, role from public.profiles where id <> $1 order by id`, [FIRST])).rows
  const before = await roles()
  await assert.rejects(db.exec(first), /first_admin/, '지정한 프로필이 없으면 실패')
  assert.equal((await db.query(`select count(*)::int n from public.admin_actions where detail ->> 'by' like 'migration%'`)).rows[0].n, 0, '실패하면 기록도 남지 않음')
  await db.exec(`insert into auth.users(id,email) values ('${FIRST}','first@x.com')`)
  assert.equal(await role(FIRST), 'user', '가입 직후는 일반 회원')
  await db.exec(first)
  assert.equal(await role(FIRST), 'admin', '지정한 프로필이 관리자가 됨')
  assert.deepEqual(await roles(), before, '다른 회원의 권한은 그대로')
  assert.deepEqual((await db.query(`select admin_id, action, detail ->> 'role' as role from public.admin_actions where target_id = $1`, [FIRST])).rows, [{ admin_id: null, action: 'set_role', role: 'admin' }], '관리자 작업 기록 1줄')
  await db.exec(sql('./member_admin_production_check.sql'))
  ok(await run(FIRST, `select public.admin_set_role($1,'admin')`, [A]), '첫 관리자가 다음 관리자를 지정할 수 있음'); assert.equal(await role(A), 'admin')
  console.log('first_admin pglite test passed')
}
