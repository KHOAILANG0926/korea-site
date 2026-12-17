import { useI18n, type TextKey } from '../i18n'
import type { Listing } from '../data/types'
import { jobPhoto } from './jobPhoto'
import './jobMessages'

/** 대표 사진 칸(목록 카드·상세 공용). 사업장 사진과 직무 참고 이미지를 이름표로 구분한다 — 참고 이미지를 실제 사업장처럼 보이게 하지 않는다.
 *  참고 이미지가 아직 없는 장면은 '사진 준비 중' 자리(장면 이름)만 — 다른 직무 사진·가짜 사진으로 채우지 않는다. */
export function JobPhotoView({ l, testid }: { l: Pick<Listing, 'id' | 'title' | 'desc' | 'imageUrl' | 'attrs'>; testid: string }) {
  const { t } = useI18n(); const p = jobPhoto(l)
  const [cls, env] = p.kind === 'reference' && p.scene ? p.scene.split('-') : []
  // 환경 이름이 분류 이름에 이미 들어 있으면(편의점·마트 + 편의점) 한 번만
  const occ = cls ? t(`occ.${cls}` as TextKey) : ''; const envName = env ? t(`env.${env}` as TextKey) : ''
  const scene = [occ, envName && !occ.includes(envName) ? envName : ''].filter(Boolean).join(' · ')
  const label = p.kind === 'workplace' ? t('photo.work' as TextKey) : p.src ? t((p.ai ? 'photo.refAi' : 'photo.ref') as TextKey) : ''
  return <>
    {p.src ? <img src={p.src} alt={scene} loading="lazy" /> : <span className="jp-todo" data-testid={`${testid}-todo`}><i aria-hidden="true">📷</i><b>{scene || t('photo.todo' as TextKey)}</b><small>{t('photo.todo' as TextKey)}</small></span>}
    {label && <span className={`jp-tag jp-tag--${p.kind}`} data-testid={`${testid}-tag`}>{label}</span>}
  </>
}
