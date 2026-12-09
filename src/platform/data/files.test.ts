import { describe, expect, it } from 'vitest'
import { imagePath, validateImage, IMAGE_MAX_BYTES } from './files'

describe('이미지 올리기 규칙', () => {
  it('형식·크기를 서버 한도와 같게 거른다', () => {
    expect(() => validateImage({ type: 'image/png', size: 1000 })).not.toThrow()
    expect(() => validateImage({ type: 'application/pdf', size: 1000 })).toThrow()
    expect(() => validateImage({ type: 'image/png', size: IMAGE_MAX_BYTES + 1 })).toThrow()
    expect(() => validateImage({ type: 'image/png', size: 0 })).toThrow()
  })
  it('저장 경로의 첫 폴더는 본인 id, 확장자는 안전하게', () => {
    expect(imagePath('u1', 'a.PNG', 5, 0.5).startsWith('u1/5-')).toBe(true)
    expect(imagePath('u1', 'x.p/n g', 5, 0.5)).toMatch(/^u1\/5-\w+\.\w+$/)
  })
})
