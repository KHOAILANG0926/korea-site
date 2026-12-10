// Supabase Realtime은 프로젝트에 처음 접속이 들어올 때 realtime 스키마(realtime.messages·topic() 등)를 만든다
// (2026-12-09 실측: 접속 전 표 없음 → 첫 접속 뒤 생성). 정책(0200) 적용 전에 공개 키로 한 번 접속해 초기화를 일으킨다. DB를 직접 바꾸지 않는다.
const key = process.env.SUPABASE_ANON_KEY?.trim()
if (!key) { console.log('SUPABASE_ANON_KEY 없음 — 건너뜀'); process.exit(0) }
const reply = await new Promise((resolve) => {
  const ws = new WebSocket(`wss://${process.env.SUPABASE_PROJECT_REF}.supabase.co/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`)
  const t = setTimeout(() => resolve('시간 초과'), 20000)
  ws.onopen = () => ws.send(JSON.stringify({ topic: 'realtime:init', event: 'phx_join', payload: { config: { broadcast: { self: false }, presence: { key: '' }, private: false } }, ref: '1' }))
  ws.onmessage = (m) => { clearTimeout(t); ws.close(); resolve(String(m.data).slice(0, 200)) }
  ws.onerror = (e) => { clearTimeout(t); resolve('오류 ' + (e.message ?? e.type)) }
})
console.log('realtime 초기화 접속: ' + reply)
if (!reply.includes('"status":"ok"')) { console.error('::error::Realtime 접속 실패 — realtime 스키마가 만들어지지 않았을 수 있음'); process.exit(1) }
await new Promise((r) => setTimeout(r, 10000)) // 서비스가 스키마를 만들 시간
