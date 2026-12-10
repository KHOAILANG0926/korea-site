import { chromium } from 'playwright'
const t = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF
const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `select (select count(*) from auth.users) users,(select count(*) from listings) listings,(select count(*) from threads) threads,(select count(*) from storage.objects) files` }) })
console.log('DB 잔존', JSON.stringify(await r.json()))
const b = await chromium.launch()
for (const [name, vp] of [['pc', { width: 1366, height: 800 }], ['mobile', { width: 390, height: 800 }]]) {
  const p = await (await b.newContext({ viewport: vp })).newPage(); const bad = []
  p.on('response', (x) => { if (x.status() >= 400) bad.push(x.status() + ' ' + x.url().slice(0, 80)) })
  await p.goto('https://korea-site-psi.vercel.app/', { waitUntil: 'networkidle' })
  console.log(name, '홈 live 시험글 표시:', (await p.locator('text=/live 17968/').count()), '오류응답', JSON.stringify(bad))
  await p.goto('https://korea-site-psi.vercel.app/auth', { waitUntil: 'networkidle' })
  const order = await p.locator('.auth-socials button').allInnerTexts(); console.log(name, '로그인 버튼 순서', JSON.stringify(order))
}
await b.close()
