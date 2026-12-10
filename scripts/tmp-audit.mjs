const t = process.env.SUPABASE_ACCESS_TOKEN
const r = await fetch('https://api.supabase.com/v1/projects/wuorkrreiryqrfhajgwz/database/query', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `select coalesce(raw_app_meta_data->>'provider','?') provider, (email_confirmed_at is not null) confirmed, (email is null) no_email, created_at from auth.users order by created_at` }) })
for (const u of await r.json()) console.log('회원', u.provider, '확인됨', u.confirmed, '이메일없음', u.no_email, u.created_at)
const c = await fetch('https://wuorkrreiryqrfhajgwz.supabase.co/auth/v1/settings', { headers: { apikey: process.env.SUPABASE_ANON_KEY.trim() } }); const s = await c.json()
console.log('설정 메일확인 자동가입', s.mailer_autoconfirm, '이메일 가입', !s.disable_signup, '전화 가입', s.external?.phone, 'Google', s.external?.google)
