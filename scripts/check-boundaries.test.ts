import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { check } from './check-boundaries.mjs'

function tree(files: Record<string, string>) {
  const d = mkdtempSync(join(tmpdir(), 'b-'))
  for (const [p, c] of Object.entries(files)) { mkdirSync(join(d, p, '..'), { recursive: true }); writeFileSync(join(d, p), c) }
  return d
}
describe('경계 검사', () => {
  it('실제 src는 통과', () => { expect(check('src')).toEqual([]) })
  it('블록→다른 블록 차단', () => { expect(check(tree({ 'blocks/a/x.ts': "import '../b/y'", 'blocks/b/y.ts': '' })).length).toBe(1) })
  it('블록→app 차단', () => { expect(check(tree({ 'blocks/a/x.ts': "import '../../app/z'", 'app/z.ts': '' })).length).toBe(1) })
  it('platform→블록 차단', () => { expect(check(tree({ 'platform/x.ts': "import '../blocks/a/y'", 'blocks/a/y.ts': '' })).length).toBe(1) })
  it('블록→platform 허용', () => { expect(check(tree({ 'blocks/a/x.ts': "import '../../platform/p'", 'platform/p.ts': '' }))).toEqual([]) })
  it('data 밖 supabase·localStorage 차단', () => {
    expect(check(tree({ 'platform/x.ts': "import { createClient } from '@supabase/supabase-js'" })).length).toBe(1)
    expect(check(tree({ 'blocks/a/x.ts': 'localStorage.getItem("a")' })).length).toBe(1)
    expect(check(tree({ 'platform/data/x.ts': "import '@supabase/supabase-js'; localStorage.x" }))).toEqual([])
  })
})
