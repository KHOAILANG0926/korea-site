// Supabase Realtime 서비스는 프로젝트에 처음 접속이 들어올 때 realtime 스키마(realtime.messages 등)를 만든다.
// 정책(0200)을 적용하기 전에 공개 키로 한 번 접속해 그 초기화를 일으킨다. DB를 직접 바꾸지 않는다.
import { createClient } from '@supabase/supabase-js'
const url = `https://${process.env.SUPABASE_PROJECT_REF}.supabase.co`
const key = process.env.SUPABASE_ANON_KEY
if (!key) { console.log('SUPABASE_ANON_KEY 없음 — 건너뜀'); process.exit(0) }
const sb = createClient(url, key, { auth: { persistSession: false } })
const status = await new Promise((resolve) => {
  const t = setTimeout(() => resolve('TIMEOUT'), 20000)
  sb.channel('realtime-init').subscribe((s) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(s)) { clearTimeout(t); resolve(s) } })
})
console.log(`realtime 접속 결과: ${status}`)
await sb.removeAllChannels()
process.exit(0)
