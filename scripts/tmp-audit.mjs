const t = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF
async function q(s) { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: s }) }); return r.json() }
const show = async (n, s) => { console.log('== ' + n); for (const r of (await q(s))) console.log(Object.values(r).join(' | ')) }
await show('users', `select u.id, u.email, u.created_at, (select count(*) from listings l where l.owner_id=u.id) listings, (select count(*) from threads th where th.created_by=u.id) threads from auth.users u order by created_at`)
await show('listings', `select id, title, owner_id, created_at from listings order by created_at`)
await show('threads', `select count(*) from threads`)
