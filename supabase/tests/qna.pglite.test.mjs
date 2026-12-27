// qna(질문/답변) 마이그레이션 시험(PGlite, 운영·클라우드 DB 접속 없음). 실행: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const sql = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [Q, A, STF, B] = [U(1), U(2), U(3), U(4)]
const db = new PGlite()
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
grant usage on schema public to anon, authenticated; grant usage on schema auth to anon, authenticated;`)
// 공고·신고·회원 권한에 닿는 앞선 마이그레이션(listing_applications 시험과 같은 순서)
for (const f of ['20261207000000_platform_core', '20261209000000_listings_extension']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated') // 실제 Supabase 기본 권한 재현
for (const f of ['20261210000000_member_admin', '20261211000000_member_admin_grants', '20261212000000_member_signup', '20261213000000_member_account', '20261214000000_listing_search', '20261215000000_listing_location', '20261222000000_listing_applications']) await db.exec(sql(`../migrations/${f}.sql`))
await db.exec(`insert into auth.users(id,email) values ('${Q}','o@x.com'),('${A}','a@x.com'),('${STF}','s@x.com'),('${B}','b@x.com');`)
await db.exec(sql('../migrations/20261226000000_staff_role.sql'))
await db.exec(`update public.profiles set role='staff' where id='${STF}'`)
await db.exec(sql('../migrations/20261228000000_qna.sql'))
await db.exec(sql('./qna_production_check.sql'))

const as = async (uid, fn) => { await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false)`); try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`) } }
const run = (uid, q, p = []) => as(uid, () => db.query(q, p).then((r) => ({ ok: true, rows: r.rows, n: r.affectedRows ?? r.rows.length }), (e) => ({ ok: false, msg: e.message })))
const ok = (r, m) => { assert.equal(r.ok, true, `${m} — ${r.msg ?? ''}`); return r }
const no = (r, m, re) => { assert.equal(r.ok, false, m); if (re) assert.match(r.msg, re, m) }
const get = async (uid, id) => ok(await run(uid, 'select public.qna_get($1) d', [id]), '읽기').rows[0].d
const list = async (uid, args = '') => ok(await run(uid, `select public.qna_list(${args}) d`), '목록').rows[0].d

// 비회원은 읽기만, 표는 누구도 직접 못 만진다
no(await run(null, `select public.qna_ask('health','Đi bệnh viện thế nào?')`), '비회원은 질문 못 함', /permission denied/)
for (const t of ['questions', 'answers', 'answer_helpful']) { no(await run(null, `select * from public.${t}`), `비회원 ${t} 직접 읽기`, /permission denied/); no(await run(A, `select * from public.${t}`), `회원 ${t} 직접 읽기`, /permission denied/) }
const q1 = ok(await run(Q, `select public.qna_ask('health','Đi bệnh viện một mình được không?','Tôi đau lưng','','vi') id`), '질문').rows[0].id
no(await run(Q, `select public.qna_ask('gossip','주제가 이상함')`), '없는 주제', /topic/); no(await run(Q, `select public.qna_ask('work','a')`), '너무 짧은 제목', /title/)
no(await run(Q, `select public.qna_ask('work','사진 주소 확인','','https://evil.example/x.png')`), '우리 저장소가 아닌 사진 거절', /image_url/)
assert.equal((await list(null)).rows[0].lead, 'Tôi đau lưng', '답이 없으면 질문 앞부분'); assert.equal((await list(null, `p_open => true`)).total, 1)
// 답변·알림·도움·고르기
const a1 = ok(await run(A, `select public.qna_answer($1,'Gọi điện hỏi trước nhé','vi') id`, [q1]), '답변').rows[0].id
const a2 = ok(await run(B, `select public.qna_answer($1,'통역이 있는 병원을 찾으세요','ko') id`, [q1]), '답변 2').rows[0].id
assert.equal((await db.query(`select count(*)::int n from public.notices where member_id=$1 and link=$2`, [Q, `/qna/${q1}`])).rows[0].n, 2, '질문한 사람에게 알림')
ok(await run(Q, `select public.qna_helpful($1)`, [a2]), '도움'); no(await run(B, `select public.qna_helpful($1)`, [a2]), '자기 답에는 못 누름', /self/)
let g = await get(Q, q1); assert.deepEqual(g.answers.map((x) => [x.id, x.helpful, x.voted]), [[a2, 1, true], [a1, 0, false]], '도움 많은 답 먼저'); assert.equal(g.owner_name, 'o')
no(await run(A, `select public.qna_pick($1)`, [a2]), '질문한 사람만 고름', /forbidden/)
ok(await run(Q, `select public.qna_pick($1)`, [a1]), '고르기'); g = await get(null, q1); assert.equal(g.best_id, a1); assert.equal(g.answers[0].id, a1, '고른 답이 맨 앞'); assert.equal(g.answers[1].voted, false)
assert.match((await list(null)).rows[0].lead, /Gọi điện/); assert.equal((await list(null, `p_open => true`)).total, 0)
ok(await run(Q, `select public.qna_helpful($1)`, [a2]), '도움 취소'); assert.equal((await get(Q, q1)).answers[1].helpful, 0)
// 찾기: 성조·대소문자 무시, 주제, 쪽
assert.equal((await list(null, `p_q => 'benh vien'`)).total, 1); assert.equal((await list(null, `p_q => '100%'`)).total, 0); assert.equal((await list(null, `p_topic => 'work'`)).total, 0)
assert.equal((await list(null, `p_page => 2`)).rows.length, 0)
// 번역할 글
assert.deepEqual(ok(await run(null, 'select public.qna_texts($1::uuid[], true) d', [[q1]]), '글').rows[0].d, ['Đi bệnh viện một mình được không?', 'Tôi đau lưng', 'Gọi điện hỏi trước nhé', '통역이 있는 병원을 찾으세요'])
assert.equal(ok(await run(null, 'select public.qna_texts($1::uuid[]) d', [[q1]]), '목록 글').rows[0].d.length, 2)
// 내리기: 쓴 사람·직원만, 줄은 남음
no(await run(A, `select public.qna_remove($1)`, [a2]), '남의 답 못 내림', /forbidden/); ok(await run(STF, `select public.qna_remove($1)`, [a1]), '직원이 내림')
g = await get(Q, q1); assert.equal(g.best_id, null); assert.equal(g.answers.length, 1); assert.equal((await list(null)).rows[0].answers, 1); assert.equal((await db.query('select count(*)::int n from public.answers')).rows[0].n, 2)
// 차단·정지·하루 한도
await db.exec(`insert into public.blocks(blocker_id, blocked_id) values ('${Q}','${A}')`); assert.equal(await get(A, q1), null, '차단 관계면 안 보임'); no(await run(A, `select public.qna_answer($1,'답')`, [q1]), '차단 관계면 답 못 함', /not_found/)
await db.exec(`insert into public.member_suspensions(member_id, until) values ('${B}', now() + interval '1 day')`); no(await run(B, `select public.qna_answer($1,'또 답')`, [q1]), '정지 회원', /suspended/)
for (let i = 0; i < 9; i++) ok(await run(Q, `select public.qna_ask('life','질문 번호 ${i}')`), '질문 더'); no(await run(Q, `select public.qna_ask('life','열한 번째')`), '하루 10개', /too_many/)
assert.equal((await list(null)).rows.length, 10); assert.equal((await list(null)).total, 10)
// 신고 대상, 탈퇴하면 글도 사라지고 수가 맞음
ok(await run(A, `insert into public.reports(target_kind, target_id, reason) values ('answer', $1, 'spam')`, [a2]), '답변 신고'); no(await run(A, `insert into public.reports(target_kind, target_id, reason) values ('room', 'x', 'spam')`), '없는 대상')
await db.exec(`delete from auth.users where id='${B}'`); assert.equal((await list(null, `p_q => 'benh vien'`)).rows[0].answers, 0)
await db.exec(`delete from auth.users where id='${Q}'`); assert.equal((await db.query('select count(*)::int n from public.questions')).rows[0].n, 0)
console.log('qna: 시험 통과')
