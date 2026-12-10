import { RepoError } from '../data/errors'
import type { MsgKey } from '../i18n'

/** 오류 → 사용자에게 보일 글 키. 화면마다 따로 고르지 않고 여기서 한 번에 정한다. */
export function authErrorKey(e: unknown, fallback: MsgKey = 'auth.error'): MsgKey {
  if (!(e instanceof RepoError)) return fallback
  switch (e.code) {
    case 'invalid_credentials': return 'auth.err.invalid'
    case 'email_not_confirmed': return 'auth.err.notConfirmed'
    case 'rate_limited': return 'auth.err.rate'
    case 'weak_password': return 'auth.err.weak'
    case 'same_password': return 'auth.err.same'
    case 'unsupported': return 'auth.zaloNotReady'
    case 'last_admin': return 'acct.lastAdmin'
    case 'invalid_file': return 'auth.photoBad'
    default: return fallback
  }
}
