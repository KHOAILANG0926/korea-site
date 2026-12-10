// 1회용: 시험 생성 기록(이메일 안 시각 = 계정 생성 시각, 등록물 제목 = 'live <시각>')과 대조해 확정된 계정만 삭제
const t = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF
async function q(s) { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: s }) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j }
const users = await q(`select id, email, extract(epoch from created_at)*1000 as ms from auth.users`)
const confirmed = []
for (const u of users) {
  const m = u.email.match(/^(?:live-[abc]-(\d{13})@mailinator\.com|livecheck\.[abc]\.(\d{13})\.[a-z0-9]+@gmail\.com)$/)
  if (!m) { console.log('제외(패턴 불일치):', u.id); continue }
  const stamp = Number(m[1] ?? m[2]); const diffSec = (Number(u.ms) - stamp) / 1000
  if (diffSec < 0 || diffSec > 30) { console.log('제외(생성시각 불일치):', u.email, diffSec); continue }
  const ls = await q(`select title from listings where owner_id='${u.id}'`)
  if (ls.some((l) => l.title !== `live ${stamp}`)) { console.log('제외(시험 아닌 등록물):', u.email); continue }
  confirmed.push(u.id); console.log('확정', u.email, `생성차 ${diffSec.toFixed(1)}s`, `등록물 ${ls.length}`)
}
console.log('확정 대상', confirmed.length, '/ 전체', users.length)
if (confirmed.length) { const del = await q(`delete from auth.users where id in (${confirmed.map((i) => `'${i}'`).join(',')}) returning id`); console.log('삭제', del.length) }
const left = await q(`select (select count(*) from auth.users) users, (select count(*) from auth.users where email like 'live-%@mailinator.com' or email like 'livecheck.%') test_users, (select count(*) from listings) listings, (select count(*) from listings where title like 'live %') test_listings, (select count(*) from threads) threads, (select count(*) from messages) messages, (select count(*) from profiles) profiles`)
console.log('정리 후', JSON.stringify(left))
