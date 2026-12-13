// 저장소(로컬·Supabase)가 같은 오류 이름을 쓴다. 화면은 이 코드만 보고 안내 글을 고른다.
export type RepoErrorCode = 'not_signed_in' | 'blocked' | 'not_member' | 'empty' | 'self' | 'not_found' | 'forbidden' | 'unsupported' | 'invalid_file' | 'suspended' | 'invalid_credentials' | 'email_not_confirmed' | 'rate_limited' | 'weak_password' | 'same_password' | 'last_admin' | 'already_applied' | 'own_listing' | 'external_listing' | 'expiry_too_far' | 'decided' | 'withdrawn' | 'unknown'
export class RepoError extends Error {
  constructor(public code: RepoErrorCode, detail?: string) { super(detail ? `${code}: ${detail}` : code) }
}
