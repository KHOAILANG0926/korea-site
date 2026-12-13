// message_extension·chat_media_storage 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, C] = [U(1), U(2), U(3)]
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated;
`)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated')
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261217000000_message_translations', '20261218000000_message_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${A}','a@x.com'),('${B}','b@x.com'),('${C}','c@x.com');`)
const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, sql, params = []) => as(uid, () => db.query(sql, params).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`)
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const t = (await run(A, `select public.open_direct($1) id`, [B])).rows[0].id
const send = (u, kind, body, extra = {}) => run(u, `insert into public.messages(thread_id,body,kind,reply_to,meta) values ($1,$2,$3,$4,$5::jsonb) returning id`, [t, body, kind, extra.reply ?? null, JSON.stringify(extra.meta ?? {})])
const m1 = (await send(A, 'text', '안녕하세요')).rows[0].id
no(await send(A, 'text', '   '), '빈 글자 메시지 거절')
// 답장
ok(await send(B, 'text', '네!', { reply: m1 }), '답장')
const t2 = (await run(A, `select public.open_direct($1,'job','listing:x') id`, [B])).rows[0].id
no(await run(A, `insert into public.messages(thread_id,body,reply_to) values ($1,'다른 방 답장',$2)`, [t2, m1]), '다른 대화방 글에 답장 거절', /invalid_reply/)
// 첨부: 대화방/보낸 사람 폴더 경로만
ok(await send(A, 'image', '', { meta: { path: `${t}/${A}/a.png` } }), '사진 메시지')
no(await send(A, 'image', '', { meta: { path: `${t}/${B}/a.png` } }), '남의 폴더 경로 거절', /invalid_attachment/)
no(await send(A, 'file', '', { meta: { path: `${t2}/${A}/a.pdf` } }), '다른 대화방 경로 거절', /invalid_attachment/)
no(await send(A, 'voice', '', { meta: {} }), '경로 없는 음성 거절', /invalid_attachment/)
assert.ok((await run(B, `select text from public.notices`)).rows.some((r) => /a: 사진을 보냈어요/.test(r.text)), '사진 알림 글(첨부 이름 없이 종류 안내만)')
// 직접 위조 거절
no(await run(A, `insert into public.messages(thread_id,body,deleted_at) values ($1,'x',now())`, [t]), '삭제 표시한 채로 직접 작성 거절', /invalid_state/)
no(await run(A, `update public.messages set body='직접 수정' where id=$1`, [m1]), '직접 수정 거절')
no(await run(A, `delete from public.messages where id=$1`, [m1]), '직접 삭제 거절')
// 수정
await db.query(`insert into public.message_translations(message_id,lang,body,done_at) values ($1,'vi','Xin chào',now())`, [m1])
no(await run(B, `select public.edit_message($1,'남의 글')`, [m1]), '남의 글 수정 거절', /forbidden/)
no(await run(A, `select public.edit_message($1,'  ')`, [m1]), '빈 글로 수정 거절', /invalid_body/)
ok(await run(A, `select public.edit_message($1,'수정한 글')`, [m1]), '내 글 수정')
no(await run(A, `select public.edit_message($1,'x','<b>')`, [m1]), '이상한 언어 값 거절', /invalid_lang/)
ok(await run(A, `select public.edit_message($1,'Sửa rồi','vi')`, [m1]), '수정하며 언어도 갱신')
assert.equal((await db.query('select lang, body from public.messages where id=$1', [m1])).rows[0].lang, 'vi', '수정한 글의 언어로 바뀜')
ok(await run(A, `select public.edit_message($1,'수정한 글')`, [m1]), '언어 없이 수정하면 언어 그대로')
assert.equal((await db.query('select lang from public.messages where id=$1', [m1])).rows[0].lang, 'vi')
assert.equal((await db.query(`select body, edited_at is not null e from public.messages where id=$1`, [m1])).rows[0].e, true)
assert.equal((await db.query(`select count(*)::int n from public.message_translations where message_id=$1`, [m1])).rows[0].n, 0, '수정하면 저장된 번역이 지워진다(옛 번역 재사용 방지)')
await db.exec(`update public.messages set created_at = now() - interval '25 hours' where id = ${m1}`)
no(await run(A, `select public.edit_message($1,'늦은 수정')`, [m1]), '24시간 지난 수정 거절', /edit_window_closed/)
// 삭제
const m2 = (await send(A, 'text', '지울 글')).rows[0].id
no(await run(B, `select public.delete_message($1)`, [m2]), '남의 글 삭제 거절', /forbidden/)
ok(await run(A, `select public.delete_message($1)`, [m2]), '내 글 삭제')
const d = (await db.query(`select body, deleted_at is not null d from public.messages where id=$1`, [m2])).rows[0]; assert.deepEqual(d, { body: '', d: true }, '삭제하면 글이 비고 자리만 남는다')
no(await run(A, `select public.edit_message($1,'되살리기')`, [m2]), '삭제된 글 수정 거절', /not_editable/)
// 번역 신청과 수정·삭제: 수정 전 신청은 저장 못 하고, 수정 뒤 신청은 새 본문을 받으며, 삭제된 글은 번역 신청 거절
const svc = async (q, p) => { await db.exec('set role service_role'); try { return await db.query(q, p).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })) } finally { await db.exec('reset role') } }
await db.exec('grant usage on schema public to service_role')
const m3 = (await send(A, 'text', '처음 글')).rows[0].id
const c1 = (await svc(`select public.claim_translation($1,'vi',$2) c`, [m3, B])).rows[0].c
assert.equal(c1.status, 'claimed'); assert.equal(c1.text, '처음 글')
ok(await run(A, `select public.edit_message($1,'고친 글')`, [m3]), '번역 중 수정')
assert.equal((await svc(`select public.save_translation($1,'vi',$2,'옛 번역') s`, [m3, c1.claim_id])).rows[0].s, false, '수정 전 신청의 번역은 저장 못 함')
const c2 = (await svc(`select public.claim_translation($1,'vi',$2) c`, [m3, B])).rows[0].c
assert.equal(c2.status, 'claimed'); assert.equal(c2.text, '고친 글', '수정 뒤 신청은 새 본문')
ok(await run(A, `select public.delete_message($1)`, [m3]), '번역 중 삭제')
assert.equal((await svc(`select public.save_translation($1,'vi',$2,'번역') s`, [m3, c2.claim_id])).rows[0].s, false, '삭제 전 신청의 번역은 저장 못 함')
no(await svc(`select public.claim_translation($1,'en',$2) c`, [m3, B]), '삭제된 글 번역 신청 거절', /forbidden/)
no(await run(B, `select public.claim_translation($1,'en',$2) c`, [m3, B]), '회원은 번역 신청 직접 호출 불가')
// 일정 제안
no(await send(A, 'appointment', '면접', { meta: { at: '2026-12-20T14:00:00Z', state: 'accepted' } }), '처음부터 수락 상태로 위조 거절', /invalid_appointment/)
const ap = (await send(A, 'appointment', '면접 일정', { meta: { at: '2026-12-20T14:00:00Z', place: '정문', state: 'pending' } })).rows[0].id
no(await run(A, `select public.respond_appointment($1,'accepted')`, [ap]), '제안한 사람 본인은 응답 불가', /forbidden/)
no(await run(C, `select public.respond_appointment($1,'accepted')`, [ap]), '참여자가 아니면 거절', /forbidden/)
no(await run(B, `select public.respond_appointment($1,'maybe')`, [ap]), '모르는 응답 거절', /invalid_answer/)
ok(await run(B, `select public.respond_appointment($1,'accepted')`, [ap]), '상대가 수락')
assert.equal((await db.query(`select meta->>'state' s from public.messages where id=$1`, [ap])).rows[0].s, 'accepted')
no(await run(B, `select public.respond_appointment($1,'declined')`, [ap]), '이미 응답한 일정 재응답 거절', /not_pending/)
// 정지 회원
await db.exec(`insert into public.member_suspensions(member_id, until) values ('${B}', now() + interval '1 day')`)
const ap2 = (await send(A, 'appointment', '두번째', { meta: { at: '2026-12-21T14:00:00Z', state: 'pending' } })).rows[0].id
no(await run(B, `select public.respond_appointment($1,'accepted')`, [ap2]), '정지 회원은 일정 응답 불가', /suspended/)
await db.exec(`delete from public.member_suspensions`)
// 통화 기록
ok(await send(A, 'call', '', { meta: { mode: 'audio', result: 'missed', seconds: 0 } }), '통화 기록 메시지')
await db.exec(sql('./message_extension_production_check.sql'))

// 비공개 첨부 저장소 정책(가짜 storage 스키마로 정책만 확인)
await db.exec(`create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:greatest(cardinality(string_to_array(name, '/')) - 1, 0)] $$;
alter table storage.objects enable row level security; grant usage on schema storage to authenticated, anon; grant select, insert, delete on storage.objects to authenticated;`)
await db.exec(sql('../migrations/20261218000100_chat_media_storage.sql'))
await db.exec(sql('./message_extension_production_check.sql'))
assert.equal((await db.query(`select public from storage.buckets where id='chat-media'`)).rows[0].public, false, '대화 첨부 버킷은 비공개')
const put = (u, name) => run(u, `insert into storage.objects(bucket_id,name) values ('chat-media',$1)`, [name])
ok(await put(A, `${t}/${A}/p.png`), '참여자가 자기 폴더에 업로드')
no(await put(A, `${t}/${B}/p.png`), '남의 폴더 업로드 거절')
no(await put(C, `${t}/${C}/p.png`), '참여자가 아니면 업로드 거절')
no(await put(A, `not-a-uuid/${A}/p.png`), '대화방 아닌 경로 거절')
assert.equal((await run(B, `select * from storage.objects`)).rows.length, 1, '상대 참여자는 읽음')
assert.equal((await run(C, `select * from storage.objects`)).rows.length, 0, '참여자가 아니면 못 읽음')
assert.equal((await run(null, `select * from storage.objects`)).ok, false, '익명은 읽기 거절')
assert.equal((await run(B, `delete from storage.objects where name = '${t}/${A}/p.png'`)).n, 0, '남이 지울 수 없음')
assert.equal((await run(A, `delete from storage.objects where name = '${t}/${A}/p.png'`)).n, 1, '올린 사람은 지움')
console.log('message_extension 시험 통과')
