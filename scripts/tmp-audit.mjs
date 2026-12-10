const t = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF
async function q(s) { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: s }) }); return r.json() }
const show = async (n, s) => { console.log('== ' + n); console.log(JSON.stringify(await q(s))) }
await show('users', `select id, email, created_at, last_sign_in_at from auth.users order by created_at`)
await show('listings by live users', `select l.id, l.title, l.user_id, l.created_at from listings l join auth.users u on u.id=l.user_id where u.email like 'live-%@mailinator.com' order by l.created_at`)
await show('all listings count / non-live', `select count(*) total, count(*) filter (where title like 'live %') live_titled from listings`)
await show('fk to auth.users', `select conrelid::regclass t, conname, confdeltype from pg_constraint where confrelid='auth.users'::regclass`)
await show('fk to profiles', `select conrelid::regclass t, conname, confdeltype from pg_constraint where confrelid='public.profiles'::regclass`)
await show('delete dry-run', `begin; select count(*) from (delete from auth.users where email like 'live-%@mailinator.com' returning id) d; rollback`)
