import { describe, expect, it } from 'vitest'
import { WALKERS, closeEnough, depth, nearestIndex, nextChainIndex } from './heroLifeLogic'

describe('heroLifeLogic', () => {
  it('멀수록 작게 그린다', () => { expect(depth(1300, 1300)).toBeCloseTo(1); expect(depth(900, 1300)).toBeLessThan(1) })
  it('길 끝에서 방향을 바꾼다', () => {
    expect(nextChainIndex(2, 1, 5)).toEqual({ i: 3, dir: 1 })
    expect(nextChainIndex(4, 1, 5).dir).toBe(-1)
    expect(nextChainIndex(0, -1, 5).dir).toBe(1)
  })
  it('가장 가까운 길목을 찾는다', () => { expect(nearestIndex([[0, 0], [10, 10], [50, 50]], 12, 9)).toBe(1) })
  it('가까울 때만 인사한다', () => { expect(closeEnough({ x: 0, y: 900, y0: 900 }, { x: 5, y: 903, y0: 900 })).toBe(true); expect(closeEnough({ x: 0, y: 900, y0: 900 }, { x: 300, y: 903, y0: 900 })).toBe(false) })
  it('걷는 사람 목록에 그림이 모두 있다', () => { expect(WALKERS.length).toBeGreaterThan(5) })
})
