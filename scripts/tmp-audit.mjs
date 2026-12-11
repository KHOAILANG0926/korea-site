import { chromium } from 'playwright'
import fs from 'node:fs'
fs.mkdirSync('shots', { recursive: true })
const b = await chromium.launch(); const p = await b.newPage()
const out = []
for (const u of ['https://jobi-app-ten.vercel.app/viec-han-quoc', 'https://www.viecganban.vn/viec-han-quoc']) {
  try { await p.goto(u, { waitUntil: 'networkidle', timeout: 30000 }); await p.waitForTimeout(2500); out.push(`${u} -> ${p.url()} | ${await p.title()}`) } catch (e) { out.push(`${u} ERR ${String(e).slice(0, 100)}`) }
}
fs.writeFileSync('shots/result.txt', out.join('\n')); console.log(out.join('\n')); await b.close()
