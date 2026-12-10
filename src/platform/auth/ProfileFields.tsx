import { useEffect, useState } from 'react'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../i18n'
import type { Lang } from '../i18n'
import Avatar from '../ui/Avatar'

export interface ProfileForm { nickname: string; country: string; language: Lang; nationality: string; phone: string; avatar: File | null; terms: boolean }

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
      <label>{t('auth.phone')}<input data-testid="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={v.phone} onChange={(e) => set({ phone: e.target.value })} /><small className="muted">{t('auth.phoneNote')}</small></label>
      {showTerms && <label className="pf-terms"><input data-testid="terms" type="checkbox" checked={v.terms} onChange={(e) => set({ terms: e.target.checked })} /><span>{t('auth.terms')}</span></label>}
    </>
  )
}
