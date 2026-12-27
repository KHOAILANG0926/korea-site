import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATS, related, TIPS } from '../src/blocks/tips/data'
import { LANGS } from '../src/platform/i18n/messages'

describe('생활 꿀팁 글', () => {
  it('번호가 겹치지 않고 세 언어 글이 모두 있다', () => {
    expect(new Set(TIPS.map((x) => x.id)).size).toBe(TIPS.length)
    for (const x of TIPS) for (const l of LANGS) for (const s of [x.title, x.sub, ...x.steps.flat()]) expect(s[l].trim(), `${x.id}:${l}`).toBeTruthy()
  })
  it('사진이 실제로 있고 주제마다 글이 있다', () => {
    for (const x of TIPS) expect(existsSync(`public${x.photo}`), x.photo).toBe(true)
    for (const c of CATS) expect(TIPS.some((x) => x.cat === c)).toBe(true)
  })
  it('제도·금액이 나오는 글에는 확인한 곳이 있다(없는 것은 한국어 표현 글뿐)', () => {
    expect(TIPS.filter((x) => !x.src.length).map((x) => x.id)).toEqual(['restaurant-korean', 'cafe-korean'])
    for (const x of TIPS) for (const [, to] of x.src) expect(to).toMatch(/^https:\/\//)
  })
  it('같이 보면 좋은 글은 자기 글을 빼고 같은 주제가 먼저, 메인 질문이 가리키는 글이 있다', () => {
    const x = TIPS[0]; const r = related(x); expect(r).toHaveLength(3); expect(r).not.toContain(x); expect(r[0].cat).toBe(x.cat)
    for (const [, id] of readFileSync('src/blocks/main/HomePc.tsx', 'utf8').matchAll(/'\/tips\/([\w-]+)'/g)) expect(TIPS.some((y) => y.id === id), id).toBe(true)
  })
})
