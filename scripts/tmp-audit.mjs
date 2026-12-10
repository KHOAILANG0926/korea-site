import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(2500); await p.screenshot({ path: `shots/${n}.png`, fullPage: true }); console.log('shot', n, p.url()) }
try {
  await p.goto('https://www.albamon.com/user-account/login', { waitUntil: 'networkidle', timeout: 30000 }); await snap('1-login')
  await p.goto('https://www.albamon.com/user-account/join', { waitUntil: 'networkidle', timeout: 30000 }); await snap('2-join-choose')
  await p.getByText('통합 개인 회원가입').first().click(); await snap('3-join-form')
} catch (e) { console.log('실패', e.message.slice(0, 200)) }
await b.close()
