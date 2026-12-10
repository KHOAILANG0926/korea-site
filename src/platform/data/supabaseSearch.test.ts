import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseRepo } from './supabaseRepo'

// 서버 모드의 검색이 DB(PostgREST)에 보내는 실제 요청을 확인한다: 낱말마다 search_text 조건이 따로 붙어 AND가 된다.
describe('서버 모드 등록물 검색 요청', () => {
  afterEach(() => vi.unstubAllGlobals())
  it("'Hà Nội' → search_text 조건 2개(성조 제거·소문자), 숨김 제외·나라 조건 포함", async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(String(u)); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }) }))
    const repo = createSupabaseRepo('https://x.supabase.co\n', 'anon-key\n') // 끝 줄바꿈이 있어도 연결됨
    await repo.listings({ kinds: ['job'], query: ' Hà  Nội ', country: 'VN' })
    const u = new URL(urls.find((x) => x.includes('/rest/v1/listings'))!)
    expect(u.hostname).toBe('x.supabase.co')
    expect(u.searchParams.getAll('search_text')).toEqual(['ilike.%ha%', 'ilike.%noi%'])
    expect(u.searchParams.get('hidden')).toBe('eq.false'); expect(u.searchParams.get('kind')).toBe('in.(job)')
  })
  it('빈 검색어는 검색 조건을 붙이지 않는다', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { urls.push(String(u)); return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }) }))
    await createSupabaseRepo('https://x.supabase.co', 'k').listings({ query: '  ' })
    expect(urls.some((x) => x.includes('search_text'))).toBe(false)
  })
})
