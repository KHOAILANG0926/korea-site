import { chromium, devices } from 'playwright'
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
for (const u of ['https://www.albamon.com/user-account/login', 'https://www.albamon.com/user-account/join', 'https://m.albamon.com/']) {
  try {
    const r = await p.goto(u, { waitUntil: 'networkidle', timeout: 30000 }); await p.waitForTimeout(2500)
    console.log('## ' + u, '->', p.url(), r?.status())
    const items = await p.evaluate(() => [...document.querySelectorAll('h1,h2,h3,button,a,label,input,[role=tab]')].filter((e) => e.offsetParent !== null).map((e) => `${e.tagName.toLowerCase()}${e.type ? '[' + e.type + ']' : ''}:${(e.innerText || e.placeholder || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}`).filter((s) => !s.endsWith(':')).slice(0, 70))
    console.log(items.join(' | '))
  } catch (e) { console.log('## ' + u, '실패', e.message.slice(0, 100)) }
}
await b.close()
