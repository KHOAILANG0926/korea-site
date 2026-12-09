// 실제 Supabase 서버 점검(두 회원·제3자): 등록 공유, 1:1 대화방 생성·메시지, 실시간 수신, 비참여자 차단, 통화 신호 채널 접근.
// 필요한 값은 환경변수로만 받는다: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY(시험 회원 생성용, 로그에 출력 안 함).
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_KEY: svc } = process.env
if (!url || !anon || !svc) { console.error('환경변수 부족'); process.exit(2) }
const admin = createClient(url, svc, { auth: { persistSession: false } })
const stamp = Date.now(); const pw = 'Pw-' + stamp + '-x!'
const results = []; const ok = (n, c) => { results.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n) }

async function member(tag) {
  const email = `live-${tag}-${stamp}@example.test`
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { nickname: `L${tag}` } })
  if (error) throw error
  const c = createClient(url, anon, { auth: { persistSession: false } })
  const { error: e2 } = await c.auth.signInWithPassword({ email, password: pw }); if (e2) throw e2
  return { id: data.user.id, c }
}
const created = []
try {
  const A = await member('a'), B = await member('b'), C = await member('c'); created.push(A.id, B.id, C.id)
  ok('가입·로그인(3명)', A.id && B.id && C.id)
  const prof = await B.c.from('profiles').select('id,nickname').eq('id', B.id).single(); ok('프로필 자동 생성·본인 조회', prof.data?.nickname === 'Lb')
  const role = await A.c.from('profiles').update({ role: 'admin' }).eq('id', A.id).select(); ok('스스로 관리자 승격 불가', !role.data?.length || role.error)

  // 등록 공유: A가 등록 → B가 다른 회원/다른 연결에서 조회, 수정은 본인만
  const ins = await A.c.from('listings').insert({ kind: 'job', title: `live ${stamp}`, description: 'x', city: 'Seoul' }).select().single(); ok('A 등록(DB 저장)', !ins.error && ins.data?.id)
  const seen = await B.c.from('listings').select('id').eq('id', ins.data.id); ok('B가 A의 등록물 조회(회원 간 공유)', seen.data?.length === 1)
  const anonRead = await createClient(url, anon).from('listings').select('id').eq('id', ins.data.id); ok('비로그인 조회 가능(공개 목록)', anonRead.data?.length === 1)
  const hijack = await B.c.from('listings').update({ title: 'hacked' }).eq('id', ins.data.id).select(); ok('남의 등록물 수정 불가', !hijack.data?.length)

  // 1:1 대화 + 실시간
  const th = await A.c.rpc('open_direct', { other: B.id }); ok('1:1 대화방 생성(open_direct)', !th.error && th.data)
  const got = new Promise((res) => setTimeout(() => res(null), 15000))
  let resolveMsg; const msgSeen = new Promise((r) => (resolveMsg = r))
  const ch = B.c.channel('live-msgs').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => resolveMsg(p.new)).subscribe()
  await new Promise((r) => setTimeout(r, 2500))
  const send = await A.c.from('messages').insert({ thread_id: th.data, body: 'hello-live' }); ok('A 메시지 전송', !send.error)
  const rt = await Promise.race([msgSeen, got]); ok('B가 실시간으로 수신(다른 연결)', rt?.body === 'hello-live')
  await B.c.removeChannel(ch)
  const cRead = await C.c.from('messages').select('id').eq('thread_id', th.data); ok('제3자는 대화 못 읽음', !cRead.data?.length)
  const cSend = await C.c.from('messages').insert({ thread_id: th.data, body: 'intrude' }); ok('제3자는 전송 불가', !!cSend.error)

  // 통화 신호 채널: 참여자끼리 broadcast 수신, 제3자는 구독 거절
  const topic = `thread:${th.data}`; let signal = null
  const bch = B.c.channel(topic, { config: { private: true } }).on('broadcast', { event: 'signal' }, (m) => (signal = m.payload))
  const bsub = await new Promise((r) => bch.subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) r(s) })); ok('참여자 B 신호 채널 구독', bsub === 'SUBSCRIBED')
  const ach = A.c.channel(topic, { config: { private: true } })
  await new Promise((r) => ach.subscribe((s) => { if (s === 'SUBSCRIBED') r() }))
  await ach.send({ type: 'broadcast', event: 'signal', payload: { type: 'offer', ping: stamp } })
  await new Promise((r) => setTimeout(r, 2500)); ok('통화 신호가 상대에게 도착', signal?.ping === stamp)
  const cch = C.c.channel(topic, { config: { private: true } })
  const csub = await new Promise((r) => cch.subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) r(s) })); ok('제3자는 신호 채널 구독 거절', csub !== 'SUBSCRIBED')
  for (const c of [bch, ach, cch]) await c.unsubscribe()
} catch (e) { console.error('오류:', e.message); results.push(false) }
finally { for (const id of created) await admin.auth.admin.deleteUser(id).catch(() => {}) } // 시험 회원 정리
process.exit(results.length && results.every(Boolean) ? 0 : 1)
