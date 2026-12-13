// 실제 Supabase 서버 점검(두 회원·제3자): 등록 공유, 1:1 대화방 생성·메시지, 실시간 수신, 비참여자 차단, 통화 신호 채널 접근.
// 시험 회원 주소는 서버가 받아 주는 실제 도메인이어야 한다(example.com은 가입 단계에서 "invalid"로 거절됨 — 2026-12-10 운영 점검 로그). 이메일 확인이 꺼져 있어 메일은 발송되지 않는다.
// 필요한 값: SUPABASE_URL, SUPABASE_ANON_KEY(공개 키)뿐. service 키는 쓰지 않는다 — 시험 회원은 일반 가입(signUp)으로 만든다.
// 대시보드에서 Confirm email이 꺼져 있어야 가입 직후 로그인된다.
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'

const url = process.env.SUPABASE_URL?.trim(); const anon = process.env.SUPABASE_ANON_KEY?.trim() // Secret 끝 줄바꿈 제거(웹소켓 주소에 들어가면 401)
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
const emails = []; const threadIds = []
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
// 정리: 이 실행이 만든 시험 회원(이메일 기록)과 시험 대화방(id 기록)만 지운다. 정상 종료·오류·시간 초과 모두 같은 함수를 지난다.
async function cleanup() {
  if (cleaned) return; cleaned = true
  try {
    if (threadIds.length) await sql(`delete from threads where id in (${threadIds.map((i) => `'${i}'`).join(',')})`)
    if (emails.length) { const del = await sql(`delete from auth.users where email in (${emails.map((e) => `'${e}'`).join(',')}) returning id`); console.log(`시험 회원 정리: ${del?.length ?? 0}/${emails.length}명 삭제`) }
  } catch (e) { console.error('시험 회원 정리 실패:', e.message) }
}
let cleaned = false
// 실시간 구독 대기가 끝나지 않으면 Node가 finally 없이 코드 13으로 끝나 정리가 빠졌다(2026-12-10 원인 확인) — 제한 시간을 둬 반드시 정리하고 끝낸다.
const watchdog = setTimeout(async () => { console.error('시간 초과(5분) — 정리 후 종료'); await cleanup(); process.exit(1) }, 5 * 60 * 1000)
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

  // 접속자(presence): 앱과 같은 방식(비공개 'app' 채널, 키 등록·동기화)으로 A가 등록하면 B가 그 키를 본다
  const seenKeys = new Set(); const pb = B.c.channel('app', { config: { private: true, presence: { key: `live-b-${stamp}` } } }).on('presence', { event: 'sync' }, () => { for (const ms of Object.values(pb.presenceState())) for (const m of ms) if (m.key) seenKeys.add(m.key) })
  const pbSub = await new Promise((r) => pb.subscribe((st) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(st)) r(st) })); ok('접속자 채널 구독(로그인 회원)', pbSub === 'SUBSCRIBED')
  const pa = A.c.channel('app', { config: { private: true, presence: { key: `live-a-${stamp}` } } }); await new Promise((r) => pa.subscribe((st) => { if (st === 'SUBSCRIBED') r() }))
  await pa.track({ key: `live-a-${stamp}` }); for (let i = 0; i < 20 && !seenKeys.has(`live-a-${stamp}`); i++) await new Promise((r) => setTimeout(r, 500))
  ok('B가 A의 접속 표시를 봄', seenKeys.has(`live-a-${stamp}`))
  const pc = C.c.channel('app-other', { config: { private: true } }); const pcSub = await new Promise((r) => pc.subscribe((st) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(st)) r(st) })); ok('허용되지 않은 주제 구독 거절', pcSub !== 'SUBSCRIBED')
  for (const c of [pa, pb, pc]) await c.unsubscribe()

  // 관리자: 시험 회원 D만 DB로 관리자 지정(운영 관리자 계정은 건드리지 않음) → 권한 변경·정지·해제가 실제 서버 규칙대로 동작
  const D = await member('d'); await sql(`update public.profiles set role = 'admin' where id = '${D.id}'`)
  const noRole = await C.c.rpc('admin_set_role', { target: B.id, new_role: 'admin' }); ok('일반 회원의 권한 변경 호출 거절', !!noRole.error)
  const setRole = await D.c.rpc('admin_set_role', { target: B.id, new_role: 'admin' }); ok('관리자는 권한 부여 가능', !setRole.error)
  await D.c.rpc('admin_set_role', { target: B.id, new_role: 'user' })
  const susp = await D.c.rpc('admin_suspend', { target: B.id, p_until: new Date(Date.now() + 3600e3).toISOString(), p_reason: 'live-check' }); ok('관리자 정지 처리', !susp.error)
  const blocked = await B.c.from('listings').insert({ kind: 'job', title: 'while suspended' }); ok('정지된 회원은 등록 불가', !!blocked.error)
  await D.c.rpc('admin_suspend', { target: B.id, p_until: null, p_reason: '' })
  const after = await B.c.from('listings').insert({ kind: 'job', title: `after ${stamp}` }); ok('정지 해제 뒤 등록 가능', !after.error)

  // 이미지·파일(Storage): 본인 폴더 업로드 → 공개 주소로 실제 조회(내용 일치), 남의 폴더·허용 안 된 형식은 거절, 정리
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'); const path = `${A.id}/live-${stamp}.png`
  const up = await A.c.storage.from('media').upload(path, png, { contentType: 'image/png' }); ok('Storage 본인 폴더 업로드', !up.error)
  const pub = A.c.storage.from('media').getPublicUrl(path).data.publicUrl; const dl = await fetch(pub).catch(() => null); const bytes = dl?.ok ? Buffer.from(await dl.arrayBuffer()) : null
  ok('공개 주소로 조회(비로그인, 내용 일치)', !!bytes && bytes.equals(png) && dl.headers.get('content-type')?.startsWith('image/'))
  const hijackUp = await B.c.storage.from('media').upload(`${A.id}/hijack-${stamp}.png`, png, { contentType: 'image/png' }); ok('남의 폴더 업로드 거절', !!hijackUp.error)
  const badType = await A.c.storage.from('media').upload(`${A.id}/live-${stamp}.txt`, Buffer.from('x'), { contentType: 'text/plain' }); ok('허용 안 된 형식(txt) 거절', !!badType.error)
  const bigUp = await A.c.storage.from('media').upload(`${A.id}/big-${stamp}.png`, Buffer.alloc(5 * 1024 * 1024 + 10), { contentType: 'image/png' }); ok('5MB 초과 거절', !!bigUp.error)
  const rmOther = await B.c.storage.from('media').remove([path]); const still = await fetch(pub).catch(() => null); ok('남이 지울 수 없음(파일 유지)', !!still?.ok && !(rmOther.data?.length))
  await A.c.storage.from('media').remove([path])

  // 1:1 대화 + 실시간
  const th = await A.c.rpc('open_direct', { other: B.id }); if (th.data) threadIds.push(th.data); ok('1:1 대화방 생성(open_direct)', !th.error && th.data)
    const got = new Promise((res) => setTimeout(() => res(null), 15000))
  let subReady; const subscribed = new Promise((r) => (subReady = r)); let resolveMsg; const msgSeen = new Promise((r) => (resolveMsg = r))
  const ch = B.c.channel('live-msgs').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => resolveMsg(p.new)).on('system', {}, (p) => { if (p?.extension === 'postgres_changes' && p?.status === 'ok') subReady() }).subscribe((st, err) => console.log(`  (변경 알림 구독 상태: ${st}${err ? ' — ' + err.message : ''})`))
  await Promise.race([subscribed, new Promise((r) => setTimeout(r, 15000))]) // 서버가 변경 구독을 실제로 켠 뒤(SUBSCRIBED보다 늦게 옴)에 전송해야 한다
  const send = await A.c.from('messages').insert({ thread_id: th.data, body: 'hello-live' }); ok('A 메시지 전송', !send.error)
  const rt = await Promise.race([msgSeen, got]); ok('B가 실시간으로 수신(다른 연결)', rt?.body === 'hello-live')
  await B.c.removeChannel(ch)
  // 번역 저장·재사용(운영 검증): 실제 번역 서버(/api/translate)로 첫 번역 → 같은 메시지·언어 두 번째는 저장 결과(AI 재호출 없음) → 비참여자 거절 → 회원은 DB 번역 함수를 직접 못 부름
  const site = (process.env.SITE_URL || 'https://korea-site-psi.vercel.app').replace(/\/$/, '')
  const msgRow = await A.c.from('messages').select('id').eq('thread_id', th.data).eq('body', 'hello-live').limit(1).maybeSingle()
  const tr = async (who, mid, to) => { const { data } = await who.c.auth.getSession(); const r = await fetch(`${site}/api/translate`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify({ text: 'hello-live', to, messageId: mid }), signal: AbortSignal.timeout(40000) }).catch(() => null); return { status: r?.status ?? 0, body: await r?.json().catch(() => null) } }
  const t1 = await tr(B, Number(msgRow.data?.id), 'vi'); console.log(`  (번역 1회차: HTTP ${t1.status} ${t1.body?.error ?? ''})`)
  ok('번역 서버가 메시지를 번역·저장(운영 서버 열쇠·번역 키 정상)', t1.status === 200 && typeof t1.body?.text === 'string' && !t1.body?.stored)
  const t2 = await tr(A, Number(msgRow.data?.id), 'vi'); ok('같은 메시지+같은 언어는 저장된 번역을 재사용(AI 재호출 없음)', t2.status === 200 && t2.body?.stored === true && t2.body?.text === t1.body?.text)
  const t3 = await tr(C, Number(msgRow.data?.id), 'vi'); ok('비참여자는 번역 요청 거절', t3.status === 403)
  const direct = await A.c.rpc('claim_translation', { m: Number(msgRow.data?.id), l: 'en', uid: A.id }); ok('회원은 번역 DB 함수를 직접 못 부름(위조 차단)', !!direct.error)
  const trSeen = await A.c.from('message_translations').select('lang').eq('message_id', Number(msgRow.data?.id)); ok('참여자는 저장된 번역을 읽음', trSeen.data?.length === 1)
  const trUnseen = await C.c.from('message_translations').select('lang').eq('message_id', Number(msgRow.data?.id)); ok('비참여자는 저장된 번역을 못 읽음', !trUnseen.data?.length)
  const nts = await B.c.from('notices').select('id,text').eq('member_id', B.id); ok('메시지가 상대에게 알림으로 쌓임(notices)', (nts.data?.length ?? 0) >= 1)
  const fav = await B.c.from('favorites').insert({ member_id: B.id, ref: `listing:${ins.data.id}` }); const favRead = await B.c.from('favorites').select('ref').eq('ref', `listing:${ins.data.id}`)
  ok('관심 저장·조회(favorites)', !fav.error && favRead.data?.length === 1)
  const favOther = await A.c.from('favorites').select('ref').eq('ref', `listing:${ins.data.id}`); ok('남의 관심 목록은 못 봄', !favOther.data?.length)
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
finally { await cleanup() }
clearTimeout(watchdog)
process.exit(results.length && results.every(Boolean) ? 0 : 1)
