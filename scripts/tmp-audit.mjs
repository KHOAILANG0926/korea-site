import { chromium, devices } from 'playwright'
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' }); const p = await ctx.newPage()
const dump = async (tag) => {
  await p.waitForTimeout(2500)
  console.log('## ' + tag, '->', p.url())
  const items = await p.evaluate(() => [...document.querySelectorAll('h1,h2,h3,button,a,label,input,select,[role=tab],p')].filter((e) => e.offsetParent !== null).map((e) => `${e.tagName.toLowerCase()}${e.type ? '[' + e.type + ']' : ''}:${(e.innerText || e.placeholder || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50)}`).filter((s) => !s.endsWith(':')).slice(0, 90))
  console.log(items.join(' | '))
}
try {
  await p.goto('https://www.albamon.com/user-account/join', { waitUntil: 'networkidle', timeout: 30000 })
  await p.getByText('통합 개인 회원가입').first().click()
  await dump('개인 가입 클릭 후')
  const next = await p.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetParent !== null).map((e) => e.innerText.trim()).filter(Boolean))
  console.log('buttons:', next.join(' / '))
  for (const label of ['전체 동의', '전체동의', '동의']) {
    const el = p.getByText(label, { exact: false }).first()
    if (await el.count()) { await el.click({ timeout: 3000 }).catch(() => {}); break }
  }
  await dump('동의 시도 후')
} catch (e) { console.log('실패', e.message.slice(0, 200)) }
await b.close()
