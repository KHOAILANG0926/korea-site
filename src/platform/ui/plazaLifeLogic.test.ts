import { describe, expect, it } from 'vitest'
import { cover, near, nextStep, PEOPLE } from './plazaLifeLogic'

describe('광장 그림 움직임', () => {
  it('길 끝에서 되돌아오고 길 밖으로 나가지 않는다', () => {
    let i = 0, d: 1 | -1 = 1; const seen: number[] = []
    for (let n = 0; n < 8; n++) { [i, d] = nextStep(i, d, 3); seen.push(i) }
    expect(seen).toEqual([1, 2, 1, 0, 1, 2, 1, 0])
    expect(nextStep(0, 1, 1)).toEqual([0, 1])
  })
  it('가까이 있을 때만 말을 건다', () => { expect(near([100, 100], [130, 105])).toBe(true); expect(near([100, 100], [100, 140])).toBe(false) })
  it('칸이 넓든 좁든 그림이 빈틈없이 덮는다', () => {
    for (const [w, h] of [[516, 320], [900, 320], [380, 320]]) { const c = cover(w, h); expect(c.dx).toBeLessThanOrEqual(0); expect(c.dy).toBeLessThanOrEqual(0) }
  })
  it('사람은 겹치지 않게 오려져 있다', () => { PEOPLE.reduce((x, p) => { expect(p.at[0]).toBe(x); return x + p.at[1] }, 0) })
})
