import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(1500); await p.screenshot({ path: `shots/${n}.png`, fullPage: false }); console.log('shot', n, p.url()) }
// 우리 사이트
try {
  await p.goto('https://korea-site-psi.vercel.app/', { waitUntil: 'networkidle' }); await snap('k1-home')
  await p.getByTestId('menu-jobs').click(); await snap('k2-jobs')
  await p.goto('https://korea-site-psi.vercel.app/', { waitUntil: 'networkidle' })
  await p.getByTestId('menu-living').click(); await snap('k3-living')
} catch (e) { console.log('ours fail', e.message) }
// 알바몬·당근
for (const [n, u] of [['a1-albamon-home', 'https://m.albamon.com/'], ['a2-albamon-list', 'https://m.albamon.com/jobs/total'], ['d1-daangn-home', 'https://www.daangn.com/kr/'], ['d2-daangn-jobs', 'https://www.daangn.com/kr/jobs/']]) {
  try { await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 }); await snap(n) } catch (e) { console.log(n, 'fail', e.message.slice(0, 80)) }
}
await b.close()
