import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(1200); await p.screenshot({ path: `shots/${n}.png`, fullPage: true }); console.log('shot', n) }
await p.goto('https://korea-site-psi.vercel.app/auth', { waitUntil: 'networkidle' }); await snap('1-login')
await p.getByTestId('tab-signup').click(); await snap('2-join-choose')
await p.getByTestId('join-personal').click(); await snap('3-join-form')
await b.close()
// 1796949471
// 1796949840
