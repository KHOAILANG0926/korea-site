const t = process.env.SUPABASE_ACCESS_TOKEN
const r = await fetch('https://api.supabase.com/v1/projects/wuorkrreiryqrfhajgwz/database/query', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `select (raw_app_meta_data ? 'zalo_id') as zalo, (email like '%@zalo.invalid') as zalo_mail, coalesce(raw_app_meta_data->>'provider','?') provider, created_at from auth.users order by created_at` }) })
for (const u of await r.json()) console.log('회원', 'zalo표시', u.zalo, '잘로메일', u.zalo_mail, u.provider, u.created_at)
