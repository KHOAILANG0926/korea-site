/** 로그인 뒤 돌아갈 곳은 사이트 안 절대경로 하나만 허용(JOBI sanitizeInternalRedirect 재사용).
 *  "//evil.com"·"https://…"·"/\evil.com" 같은 바깥 주소는 거부한다. */
export function sanitizeInternalRedirect(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return undefined
  return path
}
