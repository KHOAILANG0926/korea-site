// 블록 경계 검사. 규칙:
//  platform/**  → platform만 import (blocks·app 금지)
//  blocks/<x>/** → 자기 블록 + platform만 (다른 블록·app 금지)
//  @supabase/supabase-js · localStorage · sessionStorage 는 platform/data 안에서만
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname, sep } from 'node:path'

const SRC = resolve(process.argv[2] ?? 'src')
const files = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.(tsx?|mjs)$/.test(n) ? [p] : [] })
const zone = (rel) => { const [a, b] = rel.split(sep); return a === 'blocks' ? `blocks/${b}` : a }

export function check(src = SRC) {
  const errs = []
  for (const f of files(src)) {
    if (/\.test\.tsx?$/.test(f)) continue
    const rel = relative(src, f); const z = zone(rel); const text = readFileSync(f, 'utf8')
    const inData = rel.startsWith(join('platform', 'data') + sep)
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1]
      if (spec === '@supabase/supabase-js' && !inData) errs.push(`${rel}: @supabase/supabase-js는 platform/data에서만`)
      if (!spec.startsWith('.')) continue
      const target = relative(src, resolve(dirname(f), spec)); const tz = zone(target)
      if (tz === z) continue
      if (z === 'platform' && tz !== 'platform') errs.push(`${rel}: platform은 ${tz}를 import할 수 없음 (${spec})`)
      else if (z.startsWith('blocks/') && tz !== 'platform') errs.push(`${rel}: 블록은 ${tz}를 import할 수 없음 (${spec})`)
    }
    if (!inData && /\b(localStorage|sessionStorage)\b/.test(text.replace(/\/\/.*$/gm, ''))) errs.push(`${rel}: 브라우저 저장소는 platform/data에서만`)
  }
  return errs
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const errs = check()
  if (errs.length) { console.error('경계 위반:\n' + errs.map((e) => ' - ' + e).join('\n')); process.exit(1) }
  console.log('경계 검사 통과')
}
