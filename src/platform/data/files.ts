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

/** 프로필 사진: 정사각형으로 잘라 256px로 줄인다(용량·개인정보 위험 감소). 브라우저에서만 호출. */
export async function resizeAvatar(file: File, size = 256): Promise<Blob> {
  validateImage(file)
  const bmp = await createImageBitmap(file); const side = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas'); c.width = c.height = size
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new RepoError('invalid_file'))), 'image/jpeg', 0.85))
}
export const blobToDataUrl = (b: Blob): Promise<string> => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new RepoError('invalid_file')); r.readAsDataURL(b) })

export const IMAGE_MAX_SIDE = 1600
/** 긴 쪽이 max를 넘으면 비율을 지켜 줄인 크기, 아니면 그대로(JOBI imageResize 규칙 재사용). */
export function fitSize(w: number, h: number, max = IMAGE_MAX_SIDE): { w: number; h: number } {
  const long = Math.max(w, h); if (!(long > max)) return { w, h }
  const r = max / long; return { w: Math.round(w * r), h: Math.round(h * r) }
}
/** 등록 사진: 긴 쪽 1600px 초과일 때만 JPG로 줄인다(움직이는 gif·작은 사진은 그대로). 브라우저에서만 호출. */
export async function shrinkImage(file: File): Promise<File> {
  validateImage(file)
  if (file.type === 'image/gif') return file
  const bmp = await createImageBitmap(file); const { w, h } = fitSize(bmp.width, bmp.height)
  if (w === bmp.width && h === bmp.height) { bmp.close?.(); return file }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(bmp, 0, 0, w, h); bmp.close?.()
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82))
  return blob ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file
}
