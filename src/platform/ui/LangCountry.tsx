import { Icon } from './icons'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../i18n'

/** 국가·언어 선택(따로 설정). 상단 바와 메인 머리가 같이 쓴다. */
export default function LangCountry({ className = '' }: { className?: string }) {
  const { t, language, country, setLanguage, setCountry } = useI18n()
  return (
    <div className={`lang ${className}`}>
      <label className="pill"><span className="pill-ic">{Icon.pin({ size: 18 })}</span><select aria-label={t('settings.country')} value={country} onChange={(e) => setCountry(e.target.value)} data-testid="country-select">
        {COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}
      </select></label>
      <label className="pill lang-pill"><select aria-label={t('settings.language')} value={language} onChange={(e) => setLanguage(e.target.value as typeof language)} data-testid="lang-select">
        {LANGS.map((l) => <option key={l} value={l}>{languageName(l, l)}</option>)}
      </select></label>
    </div>
  )
}
