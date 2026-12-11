import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(1500); await p.screenshot({ path: `shots/${n}.png`, fullPage: true }); console.log('shot', n) }
await p.goto('https://korea-site-psi.vercel.app/auth', { waitUntil: 'networkidle' }); await snap('a-login')
await p.getByTestId('tab-signup').click(); await snap('b-signup')
await p.getByTestId('kind-business').click(); await snap('c-signup-business')
await b.close()
