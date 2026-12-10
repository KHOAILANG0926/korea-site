const t = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF
async function q(s) { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: s }) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j }
console.log('고아 대화방', JSON.stringify(await q(`select count(*) n, count(*) filter (where created_by is null and not exists (select 1 from thread_members m where m.thread_id=threads.id)) orphan from threads`)))
const del = await q(`delete from threads where created_by is null and not exists (select 1 from thread_members m where m.thread_id=threads.id) returning id`)
console.log('삭제 대화방', del.length)
console.log('저장소 파일', JSON.stringify(await q(`select count(*) n from storage.objects`)))
console.log('정리 후', JSON.stringify(await q(`select (select count(*) from auth.users) users,(select count(*) from listings) listings,(select count(*) from threads) threads,(select count(*) from messages) messages,(select count(*) from notices) notices,(select count(*) from favorites) favorites`)))
