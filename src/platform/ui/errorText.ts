import { RepoError } from '../data/errors'
import type { MsgKey } from '../i18n'

/** 저장소 오류 → 사용자에게 보여 줄 글자 칸 */
export function errorKey(e: unknown): MsgKey {
  if (e instanceof RepoError) {
    if (e.code === 'not_signed_in') return 'common.signInFirst'
    if (e.code === 'blocked') return 'common.blocked'
    if (e.code === 'forbidden' || e.code === 'not_member') return 'err.forbidden'
    if (e.code === 'not_found') return 'common.notFound'
    if (e.code === 'invalid_file') return 'err.file'
    if (e.code === 'suspended') return 'err.suspended'
    if (e.code === 'conflict') return 'err.conflict'
    if (e.code === 'already_applied' || e.code === 'own_listing' || e.code === 'external_listing' || e.code === 'decided' || e.code === 'withdrawn') return `apply.err.${e.code}` as MsgKey
  }
  return 'err.unknown'
}
