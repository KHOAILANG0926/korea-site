// platform_core 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mig = readFileSync(new URL('../migrations/20261207000000_platform_core.sql', import.meta.url), 'utf8')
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
const zero = (r, m) => assert.equal(r.ok && r.n, 0, m)

// 프로필: 가입하면 자동 생성, 닉네임은 이름/메타데이터/이메일 앞부분 순
assert.deepEqual((await db.query(`select nickname from public.profiles order by nickname`)).rows.map((r) => r.nickname), ['Anh', 'Bora', 'admin', 'c'])
no(await run(A, `update public.profiles set role='admin' where id=$1`, [A]), '내 권한(role)은 스스로 못 올린다')
ok(await run(A, `update public.profiles set bio='안녕' where id=$1`, [A]), '내 프로필 수정')
zero(await run(A, `update public.profiles set bio='위조' where id=$1`, [B]), '남의 프로필 수정 0건')
no(await run(null, `select * from public.profiles`), '비로그인은 프로필을 못 본다')
no(await run(A, `insert into public.profiles(id,nickname) values (gen_random_uuid(),'x')`), '프로필 직접 생성 거절')

// 광장 캐릭터 + 차단 시 서로 안 보임
ok(await run(B, `insert into public.characters(member_id,name,age,gender,city) values ($1,'보라',25,'female','Seoul')`, [B]), '캐릭터 저장')
no(await run(A, `insert into public.characters(member_id,name,age,gender) values ($1,'위조',20,'male')`, [B]), '남의 캐릭터 저장 거절')
assert.equal((await run(A, `select * from public.characters`)).rows.length, 1, '캐릭터 조회')
ok(await run(A, `insert into public.blocks(blocked_id) values ($1)`, [B]), '차단')
assert.equal((await run(A, `select * from public.characters`)).rows.length, 0, '차단하면 캐릭터가 안 보임')
assert.equal((await run(B, `select * from public.blocks`)).rows.length, 0, '차단당한 쪽은 차단 목록을 못 본다')
no(await run(B, `select public.open_direct($1)`, [A]), '차단 관계로 대화 열기 거절')
ok(await run(A, `delete from public.blocks where blocked_id=$1`, [B]), '차단 해제')

// 대화
const t1 = (await run(A, `select public.open_direct($1) id`, [B])).rows[0].id
assert.equal((await run(B, `select public.open_direct($1) id`, [A])).rows[0].id, t1, '같은 두 사람은 같은 대화방')
assert.notEqual((await run(A, `select public.open_direct($1,'job','listing:x') id`, [B])).rows[0].id, t1, '채용 대화는 따로')
no(await run(A, `select public.open_direct($1)`, [A]), '자기 자신과 대화 거절')
no(await run(null, `select public.open_direct($1)`, [A]), '비로그인 대화 거절')
ok(await run(A, `insert into public.messages(thread_id,body) values ($1,'xin chào')`, [t1]), '메시지 전송')
no(await run(C, `insert into public.messages(thread_id,body) values ($1,'끼어들기')`, [t1]), '구성원이 아니면 전송 거절')
assert.equal((await run(C, `select * from public.messages`)).rows.length, 0, '구성원이 아니면 메시지 안 보임')
assert.equal((await run(B, `select * from public.messages`)).rows.length, 1, '상대는 메시지를 봄')
no(await run(A, `insert into public.messages(thread_id,sender_id,body) values ($1,$2,'사칭')`, [t1, B]), '보낸 사람 사칭 거절')
assert.equal((await run(B, `select * from public.notices`)).rows[0].link, `/chat/${t1}`, '상대에게 알림이 자동 생성')
assert.equal((await run(A, `select * from public.notices`)).rows.length, 0, '보낸 사람에겐 알림 없음')
ok(await run(B, `update public.notices set read=true`), '알림 읽음 처리')
no(await run(B, `insert into public.notices(member_id,text) values ($1,'위조')`, [B]), '알림 직접 생성 거절')
ok(await run(A, `insert into public.blocks(blocked_id) values ($1)`, [B]), '차단')
no(await run(A, `insert into public.messages(thread_id,body) values ($1,'차단 후')`, [t1]), '차단 후 전송 거절')
no(await run(B, `insert into public.messages(thread_id,body) values ($1,'차단당함')`, [t1]), '차단당한 쪽 전송도 거절')
ok(await run(A, `delete from public.blocks`), '차단 해제')

// 자유 대화방
const room = (await run(A, `select public.create_room('수다방') id`)).rows[0].id
assert.equal((await run(C, `select * from public.threads where kind='group'`)).rows.length, 1, '열린 방은 누구나 목록에서 봄')
assert.equal((await run(C, `select * from public.messages`)).rows.length, 0)
ok(await run(C, `insert into public.thread_members(thread_id,member_id) values ($1,$2)`, [room, C]), '방 참여')
no(await run(C, `insert into public.thread_members(thread_id,member_id) values ($1,$2)`, [t1, C]), '개인 대화에는 끼어들 수 없다')
ok(await run(C, `insert into public.messages(thread_id,body) values ($1,'방 메시지')`, [room]), '방에서 전송')
assert.equal((await run(A, `select * from public.messages where thread_id=$1`, [room])).rows.length, 1, '방 구성원이 봄')
ok(await run(C, `delete from public.thread_members where thread_id=$1 and member_id=$2`, [room, C]), '방 나가기')
no(await run(C, `insert into public.messages(thread_id,body) values ($1,'나간 뒤')`, [room]), '나간 뒤 전송 거절')
no(await run(A, `update public.thread_members set joined_at=now()`), 'last_read_at 외 수정 거절')

// 친구
ok(await run(A, `insert into public.friends(b_id) values ($1)`, [B]), '친구 요청')
no(await run(B, `insert into public.friends(a_id,b_id) values ($1,$2)`, [B, A]), '맞은편 중복 요청 거절')
zero(await run(A, `update public.friends set status='accepted'`), '요청한 쪽은 스스로 수락 못 함')
assert.equal((await run(B, `update public.friends set status='accepted' where a_id=$1`, [A])).n, 1, '받은 쪽이 수락')
assert.equal((await run(C, `select * from public.friends`)).rows.length, 0, '제3자는 친구 관계를 못 봄')
ok(await run(A, `insert into public.blocks(blocked_id) values ($1)`, [B]), '차단하면 친구 관계 정리')
assert.equal((await db.query(`select count(*)::int c from public.friends`)).rows[0].c, 0)
await db.exec(`delete from public.blocks`)

// 신고
ok(await run(A, `insert into public.reports(target_kind,target_id,reason) values ('member',$1,'사기')`, [B]), '신고')
no(await run(A, `insert into public.reports(target_kind,target_id,reason) values ('member',$1,' ')`, [B]), '빈 이유 거절')
assert.equal((await run(B, `select * from public.reports`)).rows.length, 0, '신고 당한 사람은 못 봄')
assert.equal((await run(ADM, `select * from public.reports`)).rows.length, 1, '관리자는 신고를 봄')
assert.equal((await run(ADM, `update public.reports set status='resolved'`)).n, 1, '관리자가 처리')
zero(await run(A, `update public.reports set status='resolved'`), '일반 회원은 처리 못 함')

// 등록물
const L = (await run(A, `insert into public.listings(kind,title,price,city) values ('room','원룸','30만','Ansan') returning id`)).rows[0].id
assert.equal((await run(null, `select * from public.listings`)).rows.length, 1, '비로그인도 등록물은 봄')
no(await run(null, `insert into public.listings(kind,title) values ('job','x')`), '비로그인 등록 거절')
no(await run(B, `insert into public.listings(kind,title,owner_id) values ('job','사칭',$1)`, [A]), '남의 이름으로 등록 거절')
zero(await run(B, `update public.listings set title='위조' where id=$1`, [L]), '남의 등록물 수정 0건')
zero(await run(B, `delete from public.listings where id=$1`, [L]), '남의 등록물 삭제 0건')
ok(await run(A, `update public.listings set hidden=true where id=$1`, [L]), '숨기기')
ok(await run(ADM, `update public.listings set hidden=false where id=$1`, [L]), '관리자는 남의 글도 숨김 해제')
ok(await run(ADM, `update public.listings set hidden=true where id=$1`, [L]), '관리자는 남의 글도 숨김')
assert.equal((await run(ADM, `select * from public.profiles`)).rows.length, 4, '관리자 회원 목록')
assert.equal((await run(B, `select * from public.listings`)).rows.length, 0, '숨기면 남에게 안 보임')
assert.equal((await run(A, `select * from public.listings`)).rows.length, 1, '본인은 봄')
assert.equal((await run(ADM, `select * from public.listings`)).rows.length, 1, '관리자는 봄')
no(await run(A, `update public.listings set owner_id=$1 where id=$2`, [B, L]), '소유자 변경 거절')
await db.exec(`update public.listings set hidden=false`)
// 확장: 새 서비스 종류·국가·속성
ok(await run(A, `insert into public.listings(kind,title,country,attrs) values ('market','새 서비스','vn','{"k":1}')`), '새 종류(market) 등록 허용')
no(await run(A, `insert into public.listings(kind,title) values ('Bad Kind','x')`), '형식 틀린 종류 거절')
no(await run(A, `insert into public.listings(kind,title,attrs) values ('job','x','[1]')`), '속성은 객체만')
no(await run(A, `insert into public.listings(kind,title,country) values ('job','x','toolongcountry')`), '국가 길이 제한')
await db.exec(`delete from public.listings where kind='market'`)
ok(await run(A, `insert into public.blocks(blocked_id) values ($1)`, [B]), '차단')
assert.equal((await run(B, `select * from public.listings`)).rows.length, 0, '차단 관계는 등록물도 안 보임')
await db.exec(`delete from public.blocks`)

// 관심
ok(await run(B, `insert into public.favorites(ref) values ('listing:${L}')`), '관심 등록')
no(await run(B, `insert into public.favorites(ref) values ('아무거나')`), '형식 틀린 관심 거절')
assert.equal((await run(A, `select * from public.favorites`)).rows.length, 0, '남의 관심 목록은 안 보임')

// 권한: 익명은 대화·알림·친구 모두 불가
for (const t of ['messages', 'notices', 'friends', 'threads', 'thread_members', 'blocks', 'characters', 'reports', 'favorites']) no(await run(null, `select * from public.${t}`), `익명은 ${t} 접근 불가`)
no(await run(null, `select public.create_room('x')`), '익명 방 만들기 거절')
// 실시간 접근(realtime.messages 정책): 대화방 참여 회원만 통화 신호 주제 접근
await db.exec(`create schema realtime; create table realtime.messages (id serial primary key, topic text, extension text); alter table realtime.messages enable row level security;
 create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
 grant usage on schema realtime to anon, authenticated; grant select, insert on realtime.messages to authenticated; grant usage on sequence realtime.messages_id_seq to authenticated;`)
await db.exec(await (async () => readFileSync(new URL('../migrations/20261207000200_realtime_authz.sql', import.meta.url), 'utf8'))())
await db.exec(`insert into realtime.messages(topic, extension) values ('x','broadcast')`)
const topicAs = async (uid, topic) => { await db.exec(`select set_config('realtime.topic', '${topic}', false)`); return (await run(uid, `select count(*)::int n from realtime.messages`)).rows?.[0]?.n ?? -1 }
assert.equal(await topicAs(A, `thread:${t1}`), 1, '참여 회원은 대화방 신호 주제 접근')
assert.equal(await topicAs(C, `thread:${t1}`), 0, '비참여 회원은 대화방 신호 주제 접근 불가')
assert.equal(await topicAs(A, `thread:not-a-uuid`), 0, '형식 틀린 주제 거절')
assert.equal(await topicAs(A, `other`), 0, '모르는 주제는 기본 거절')
assert.equal(await topicAs(A, `app`), 1, '접속자 주제는 로그인 회원 허용')
await db.exec(`select set_config('realtime.topic', 'thread:${t1}', false)`)
ok(await run(A, `insert into realtime.messages(topic, extension) values ('x','broadcast')`), '참여 회원 보내기')
no(await run(C, `insert into realtime.messages(topic, extension) values ('x','broadcast')`), '비참여 회원 보내기 거절')
await db.exec(`select set_config('realtime.topic', 'app', false)`)
assert.equal(await topicAs(null, 'app'), -1, '익명은 접근 불가')

// 운영 확인 SQL이 실제로 통과하는지(같은 파일을 운영 적용 뒤에도 자동 실행)
await db.exec(readFileSync(new URL('./platform_core_production_check.sql', import.meta.url), 'utf8'))
console.log('platform_core pglite test passed')
