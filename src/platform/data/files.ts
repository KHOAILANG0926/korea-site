// 이미지 올리기 공통 규칙(저장소 종류와 무관). 서버 한도(5MB·이미지 형식)와 같게 맞춰, 올리기 전에 안내한다.
import { RepoError } from './errors'

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/** 올릴 수 없는 파일이면 invalid_file 오류. */
export function validateImage(f: { type: string; size: number }): void {
  if (!IMAGE_TYPES.includes(f.type) || f.size <= 0 || f.size > IMAGE_MAX_BYTES) throw new RepoError('invalid_file')
}

/** 저장 경로: <회원id>/<시각>-<무작위>.<확장자> (첫 폴더 = 본인 id, 저장소 정책과 같음) */
export function imagePath(memberId: string, name: string, now = Date.now(), rand = Math.random()): string {
  const ext = (name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg'
  return `${memberId}/${now}-${rand.toString(36).slice(2, 8)}.${ext}`
}
