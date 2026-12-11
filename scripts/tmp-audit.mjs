import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(2500); await p.screenshot({ path: `shots/${n}.png` }); console.log('shot', n, p.url()) }
await p.goto('https://m.albamon.com/', { waitUntil: 'domcontentloaded', timeout: 30000 })
await p.waitForTimeout(2000)
for (let y = 0; y < 6; y++) { await p.evaluate(() => window.scrollBy(0, 700)); await p.waitForTimeout(500); await snap('h' + y) }
await p.goto('https://m.albamon.com/jobs/total', { waitUntil: 'domcontentloaded', timeout: 30000 })
await p.getByText('이대로 볼래요').click({ timeout: 5000 }).catch(() => {})
await snap('l0'); await p.evaluate(() => window.scrollBy(0, 900)); await snap('l1')
await b.close()
