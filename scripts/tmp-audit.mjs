const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const r = await fetch(`https://api.vercel.com/v10/projects/prj_dknSvxfFPs0q3ZvWseuM4fg5e1wG/env?upsert=true&teamId=${team}`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'ZALO_RELAY_URL', value: 'https://103-221-223-71.sslip.io/zalo/me', type: 'plain', target: ['production'] }) })
console.log('중계 주소 등록', r.status)
