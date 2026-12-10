import { describe, expect, it } from 'vitest'
import { sanitizeInternalRedirect as s } from './redirect'

describe('sanitizeInternalRedirect', () => {
  it('사이트 안 경로만 통과', () => { expect(s('/jobs/1?x=1')).toBe('/jobs/1?x=1'); expect(s('/')).toBe('/') })
  it('바깥 주소·우회는 거부', () => { for (const x of ['//evil.com', 'https://evil.com', '/\\evil.com', 'evil', '', null, undefined]) expect(s(x as string)).toBeUndefined() })
})
