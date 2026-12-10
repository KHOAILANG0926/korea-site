// 실제 Supabase 서버 점검(두 회원·제3자): 등록 공유, 1:1 대화방 생성·메시지, 실시간 수신, 비참여자 차단, 통화 신호 채널 접근.
// 시험 회원 주소는 서버가 받아 주는 실제 도메인이어야 한다(example.com은 가입 단계에서 "invalid"로 거절됨 — 2026-12-10 운영 점검 로그). 이메일 확인이 꺼져 있어 메일은 발송되지 않는다.
// 필요한 값: SUPABASE_URL, SUPABASE_ANON_KEY(공개 키)뿐. service 키는 쓰지 않는다 — 시험 회원은 일반 가입(signUp)으로 만든다.
// 대시보드에서 Confirm email이 꺼져 있어야 가입 직후 로그인된다.
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon } = process.env
if (!url || !anon || !process.env.SUPABASE_ACCESS_TOKEN || !process.env.SUPABASE_PROJECT_REF) { console.error('환경변수 부족'); process.exit(2) }
const stamp = Date.now(); const pw = 'Pw-' + stamp + '-x!'
const results = []; const ok = (n, c) => { results.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n) }

// 시험 회원: 운영은 이메일 확인이 켜져 있어(끄지 않는다) 일반 가입으로는 바로 로그인이 안 된다. 그래서 시험 회원만 DB에 '확인 완료' 상태로 직접 만들고
// (메일 발송 없음, 이름이 live-로 시작하는 시험 주소만), 로그인은 실제 서버의 비밀번호 로그인으로 한다. 끝나면 그 시험 회원만 지운다.
const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref } = process.env
async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
  const j = await r.json().catch(() => null); if (!r.ok) throw new Error(`SQL 실패(${r.status}): ${JSON.stringify(j)?.slice(0, 200)}`); return j
}
import https from 'node:https'
// 실시간 접속 진단: 웹소켓 핸드셰이크 응답 코드·본문을 그대로 보여 준다(접속 실패 원인 구분용).
const probeWs = (vsn, full) => new Promise((resolve) => {
  const u = new URL(full ?? `${url}/realtime/v1/websocket?apikey=${anon}&vsn=${vsn}`)
  const q = https.request({ host: u.host, path: u.pathname + u.search, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'x3JJHMbDL1EzLkh9GBhXDw==' } })
  q.on('upgrade', (res) => { console.log(`  (웹소켓 vsn=${vsn}: ${res.statusCode} 접속 가능)`); resolve() })
  q.on('response', (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { console.log(`  (웹소켓 vsn=${vsn}: HTTP ${res.statusCode} ${b.slice(0, 200)})`); resolve() }) })
  q.on('error', (e) => { console.log(`  (웹소켓 vsn=${vsn}: ${e.message})`); resolve() }); q.end()
})
const emails = []
async function member(tag) {
  const email = `live-${tag}-${stamp}@mailinator.com`; emails.push(email)
  const rows = await sql(`with u as (
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '${email}', extensions.crypt('${pw}', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"nickname":"L${tag}"}', now(), now(), '', '', '', '') returning id, email)
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now() from u returning user_id`)
  const c = createClient(url, anon, { auth: { persistSession: false } })
  const { data, error } = await c.auth.signInWithPassword({ email, password: pw })
  if (error) throw new Error(`로그인 실패(${error.status ?? '?'} ${error.code ?? ''}): ${error.message}`)
  return { id: data.user.id, c, created: rows?.[0]?.user_id }
}
try {
  const A = await member('a'), B = await member('b'), C = await member('c')
  ok('실서버 로그인(3명)', A.id && B.id && C.id)
  const prof = await B.c.from('profiles').select('id,nickname').eq('id', B.id).single(); ok('프로필 자동 생성·본인 조회', prof.data?.nickname === 'Lb')
  const role = await A.c.from('profiles').update({ role: 'admin' }).eq('id', A.id).select(); ok('스스로 관리자 승격 불가', !role.data?.length || role.error)

  // 등록 공유: A가 등록 → B가 다른 회원/다른 연결에서 조회, 수정은 본인만
  const ins = await A.c.from('listings').insert({ kind: 'job', title: `live ${stamp}`, description: 'x', city: 'Seoul' }).select().single(); ok('A 등록(DB 저장)', !ins.error && ins.data?.id)
  const seen = await B.c.from('listings').select('id').eq('id', ins.data.id); ok('B가 A의 등록물 조회(회원 간 공유)', seen.data?.length === 1)
  const anonRead = await createClient(url, anon).from('listings').select('id').eq('id', ins.data.id); ok('비로그인 조회 가능(공개 목록)', anonRead.data?.length === 1)
  const hijack = await B.c.from('listings').update({ title: 'hacked' }).eq('id', ins.data.id).select(); ok('남의 등록물 수정 불가', !hijack.data?.length)

  // 검색·위치(마이그레이션 20261214·15가 적용된 뒤에만): 성조 무시 검색 결과와 좌표 규칙을 실제 DB에서 확인
  const hasSearch = (await sql(`select 1 from information_schema.columns where table_schema='public' and table_name='listings' and column_name in ('search_text','lat')`))?.length === 2
  if (hasSearch) {
    const vi = await A.c.from('listings').insert({ kind: 'job', title: `Nhân viên Hà Nội ${stamp}`, description: 'x', city: 'Hà Nội', address: '12 Nguyễn Huệ', lat: 10.7745, lng: 106.7037 }).select().single(); ok('위치 있는 등록(주소·좌표 저장)', !vi.error && vi.data?.lat === 10.7745)
    const hit = await B.c.from('listings').select('id').ilike('search_text', '%ha%').ilike('search_text', '%noi%').ilike('search_text', `%${stamp}%`); ok("성조 없는 검색 'ha noi'로 찾음(실제 DB)", hit.data?.some((r) => r.id === vi.data?.id))
    const miss = await B.c.from('listings').select('id').ilike('search_text', '%ha%').ilike('search_text', '%seoul%').ilike('search_text', `%${stamp}%`); ok('없는 낱말은 못 찾음', !miss.data?.length)
    const bad = await A.c.from('listings').insert({ kind: 'job', title: 'bad', lat: 10 }); ok('좌표가 한쪽만 있으면 DB가 거절', !!bad.error)
  } else console.log('SKIP 검색·위치 점검(마이그레이션 20261214·15 적용 전)')

  // 1:1 대화 + 실시간
  const th = await A.c.rpc('open_direct', { other: B.id }); ok('1:1 대화방 생성(open_direct)', !th.error && th.data)
  await probeWs('1.0.0'); await probeWs('2.0.0')
  const cu = B.c.realtime.endPointURL().replace(anon, '<anon>'); console.log(`  (클라이언트 접속 주소: ${cu})`); await probeWs('client', B.c.realtime.endPointURL().replace(/^wss:/, 'https:'))
  const got = new Promise((res) => setTimeout(() => res(null), 15000))
  let resolveMsg; const msgSeen = new Promise((r) => (resolveMsg = r))
  const ch = B.c.channel('live-msgs').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => resolveMsg(p.new)).subscribe((st, err) => console.log(`  (변경 알림 구독 상태: ${st}${err ? ' — ' + err.message + ' ' + JSON.stringify({ t: err.cause?.type, m: err.cause?.message, c: err.cause?.code, e: String(err.cause?.error?.message ?? ''), ctor: err.cause?.constructor?.name }) : ''})`))
  await new Promise((r) => setTimeout(r, 2500))
  const send = await A.c.from('messages').insert({ thread_id: th.data, body: 'hello-live' }); ok('A 메시지 전송', !send.error)
  const rt = await Promise.race([msgSeen, got]); ok('B가 실시간으로 수신(다른 연결)', rt?.body === 'hello-live')
  await B.c.removeChannel(ch)
  const cRead = await C.c.from('messages').select('id').eq('thread_id', th.data); ok('제3자는 대화 못 읽음', !cRead.data?.length)
  const cSend = await C.c.from('messages').insert({ thread_id: th.data, body: 'intrude' }); ok('제3자는 전송 불가', !!cSend.error)

  // 통화 신호 채널: 참여자끼리 broadcast 수신, 제3자는 구독 거절
  const topic = `thread:${th.data}`; let signal = null
  const bch = B.c.channel(topic, { config: { private: true } }).on('broadcast', { event: 'signal' }, (m) => (signal = m.payload))
  const bsub = await new Promise((r) => bch.subscribe((s, err) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) { if (err) console.log(`  (신호 채널 상태: ${s} — ${err.message})`); r(s) } })); ok('참여자 B 신호 채널 구독', bsub === 'SUBSCRIBED')
  const ach = A.c.channel(topic, { config: { private: true } })
  await new Promise((r) => ach.subscribe((s) => { if (s === 'SUBSCRIBED') r() }))
  await ach.send({ type: 'broadcast', event: 'signal', payload: { type: 'offer', ping: stamp } })
  await new Promise((r) => setTimeout(r, 2500)); ok('통화 신호가 상대에게 도착', signal?.ping === stamp)
  const cch = C.c.channel(topic, { config: { private: true } })
  const csub = await new Promise((r) => cch.subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) r(s) })); ok('제3자는 신호 채널 구독 거절', csub !== 'SUBSCRIBED')
  for (const c of [bch, ach, cch]) await c.unsubscribe()
} catch (e) { console.error('오류:', e.message); results.push(false) }
finally { if (emails.length) await sql(`delete from auth.users where email in (${emails.map((e) => `'${e}'`).join(',')})`).catch((e) => console.error('시험 회원 정리 실패:', e.message)) }
process.exit(results.length && results.every(Boolean) ? 0 : 1)
