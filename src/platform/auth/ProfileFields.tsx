import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../i18n'
import type { Lang } from '../i18n'
import Avatar from '../ui/Avatar'
import PhoneField from './PhoneField'

export interface ProfileForm { nickname: string; country: string; language: Lang; nationality: string; dial: string; phone: string; avatar: File | null; terms: boolean; age14: boolean; marketing: boolean }

/** 가입·프로필 완성 화면이 같이 쓰는 입력 칸(공통 회원 정보). 한 곳에서 고치면 두 화면이 같이 바뀐다. */
export default function ProfileFields({ v, set, showTerms = true, avatarUrl }: { v: ProfileForm; set: (p: Partial<ProfileForm>) => void; showTerms?: boolean; avatarUrl?: string | null }) {
  const { t, language } = useI18n()
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => { if (!v.avatar) { setPreview(null); return } const u = URL.createObjectURL(v.avatar); setPreview(u); return () => URL.revokeObjectURL(u) }, [v.avatar])
  return (
    <>
      <label>{t('auth.nickname')} *<input data-testid="nick" value={v.nickname} maxLength={40} autoComplete="nickname" onChange={(e) => set({ nickname: e.target.value })} /></label>
      <div className="pf-photo">
        <Avatar member={{ nickname: v.nickname || '?', avatarUrl: preview ?? avatarUrl ?? null }} size={64} />
        <div>
          <span className="muted">{t('auth.photo')}</span>
          <div className="row">
            <label className="btn btn--ghost pf-file">{t('auth.photoPick')}<input data-testid="avatar-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) set({ avatar: f }); e.target.value = '' }} /></label>
            {v.avatar && <button type="button" className="btn btn--ghost" onClick={() => set({ avatar: null })}>{t('auth.photoRemove')}</button>}
          </div>
        </div>
      </div>
      <div className="pf-two">
        <label>{t('auth.country')} *<select data-testid="country" value={v.country} onChange={(e) => set({ country: e.target.value })}>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
        <label>{t('auth.language')} *<select data-testid="language" value={v.language} onChange={(e) => set({ language: e.target.value as Lang })}>{LANGS.map((l) => <option key={l} value={l}>{languageName(language, l)}</option>)}</select></label>
      </div>
      <label>{t('auth.nationality')}<select data-testid="nationality" value={v.nationality} onChange={(e) => set({ nationality: e.target.value })}><option value="">{t('auth.nationalityNone')}</option>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
      <PhoneField dial={v.dial} local={v.phone} onChange={(x) => set({ dial: x.dial, phone: x.local })} />
      {showTerms && <Consents v={v} set={set} />}
    </>
  )
}

/** 약관·만 14세·마케팅 동의(가입·프로필 완성 공통). 필수 2개, 선택 1개. */
export function Consents({ v, set, withAll = false }: { v: Pick<ProfileForm, 'terms' | 'age14' | 'marketing'>; set: (p: Partial<ProfileForm>) => void; withAll?: boolean }) {
  const { t } = useI18n()
  return (
    <>
      {withAll && <label className="pf-terms pf-all"><input data-testid="consent-all" type="checkbox" checked={v.terms && v.age14 && v.marketing} onChange={(e) => set({ terms: e.target.checked, age14: e.target.checked, marketing: e.target.checked })} /><span><b>{t('auth.consentAll')}</b></span></label>}
      <label className="pf-terms"><input data-testid="terms" type="checkbox" checked={v.terms} onChange={(e) => set({ terms: e.target.checked })} /><span>{t('auth.terms')}</span></label>
      <div className="pf-links"><Link to="/terms" target="_blank">{t('auth.viewTerms')}</Link><Link to="/privacy" target="_blank">{t('auth.viewPrivacy')}</Link></div>
      <label className="pf-terms"><input data-testid="age14" type="checkbox" checked={v.age14} onChange={(e) => set({ age14: e.target.checked })} /><span>{t('auth.age14')}</span></label>
      <label className="pf-terms"><input data-testid="marketing" type="checkbox" checked={v.marketing} onChange={(e) => set({ marketing: e.target.checked })} /><span>{t('auth.marketing')}</span></label>
    </>
  )
}
