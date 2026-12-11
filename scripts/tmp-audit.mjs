import { chromium, devices } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const snap = async (n) => { await p.waitForTimeout(2500); await p.screenshot({ path: `shots/${n}.png` }); console.log('shot', n, p.url()) }
const rows = async (n) => console.log('ROWS', n, JSON.stringify(await p.evaluate(() => {
  const out = []
  for (const el of document.querySelectorAll('ul,ol,div,section')) {
    const k = [...el.children].filter((c) => c.getBoundingClientRect().width > 100 && c.getBoundingClientRect().height > 80)
    if (k.length < 2) continue
    const tops = k.map((c) => Math.round(c.getBoundingClientRect().top + scrollY))
    const sameRow = tops.filter((t, i) => i > 0 && Math.abs(t - tops[0]) < 6).length
    if (sameRow >= 1 && el.getBoundingClientRect().width > 300) out.push([el.tagName, String(el.className).slice(0, 50), k.length, Math.round(k[0].getBoundingClientRect().width), Math.round(k[0].getBoundingClientRect().height), (k[0].innerText || '').slice(0, 30)])
  }
  return out.slice(0, 12)
})))
await p.goto('https://m.albamon.com/', { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.waitForTimeout(2500); await rows('home')
for (const [n, u] of [['jobs-total', 'https://m.albamon.com/jobs/total'], ['jobs-area', 'https://m.albamon.com/jobs/area'], ['jobs-short', 'https://m.albamon.com/jobs/short-term'], ['jobs-urgent', 'https://m.albamon.com/jobs/urgent'], ['jobs-premium', 'https://m.albamon.com/jobs/premium'], ['jobs-special', 'https://m.albamon.com/jobs/special']]) {
  try { await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 }); await p.getByText('이대로 볼래요').click({ timeout: 3000 }).catch(() => {}); await rows(n); await snap(n + '-0'); await p.evaluate(() => window.scrollBy(0, 1200)); await snap(n + '-1') } catch (e) { console.log(n, 'fail', e.message.slice(0, 60)) }
}
await b.close()
