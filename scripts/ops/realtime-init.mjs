// Supabase Realtime 서비스는 프로젝트에 처음 접속이 들어올 때 realtime 스키마(realtime.messages 등)를 만든다.
// 정책(0200)을 적용하기 전에 공개 키로 한 번 접속해 그 초기화를 일으킨다. DB를 직접 바꾸지 않는다.
import { createClient } from '@supabase/supabase-js'
const url = `https://${process.env.SUPABASE_PROJECT_REF}.supabase.co`
const key = process.env.SUPABASE_ANON_KEY
if (!key) { console.log('SUPABASE_ANON_KEY 없음 — 건너뜀'); process.exit(0) }
console.log('키 형식: ' + (key.startsWith('sb_publishable_') ? 'publishable' : key.startsWith('eyJ') ? 'jwt(anon)' : '기타'))
const sb = createClient(url, key, { auth: { persistSession: false } })
for (const path of ['/realtime/v1/api/ping', '/rest/v1/']) { try { const r = await fetch(url + path, { headers: { apikey: key } }); console.log(`${path} → HTTP ${r.status} ${(await r.text()).slice(0, 150)}`) } catch (e) { console.log(`${path} 실패 ${e.message}`) } }
await new Promise((resolve) => {
  const ws = new WebSocket(`wss://${process.env.SUPABASE_PROJECT_REF}.supabase.co/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`)
  const t = setTimeout(() => { console.log('raw ws: 시간 초과'); resolve() }, 15000)
  ws.onopen = () => { console.log('raw ws: 열림'); ws.send(JSON.stringify({ topic: 'realtime:raw-init', event: 'phx_join', payload: { config: { broadcast: { self: false }, presence: { key: '' }, private: false } }, ref: '1' })) }
  ws.onmessage = (m) => { console.log('raw ws 수신: ' + String(m.data).slice(0, 300)); clearTimeout(t); ws.close(); resolve() }
  ws.onerror = (e) => console.log('raw ws 오류: ' + (e.message ?? e.type))
  ws.onclose = (e) => { console.log(`raw ws 닫힘: code=${e.code} reason=${e.reason}`); clearTimeout(t); resolve() }
})
const status = await new Promise((resolve) => {
  const t = setTimeout(() => resolve('TIMEOUT'), 20000)
  sb.channel('realtime-init').subscribe((s, err) => { if (err) console.log('오류 상세: ' + String(err?.message ?? err).slice(0, 300)); if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) { clearTimeout(t); resolve(s) } })
})
console.log(`realtime 접속 결과: ${status}`)
await sb.removeAllChannels()
process.exit(0)
