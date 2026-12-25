import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../platform/ui/icons'
import { useI18n } from '../../platform/i18n'
import { krText } from '../../platform/listings/krTerms'
import { KR_REGIONS } from '../../platform/listings/regions'

/** 메인 통합 검색 칸(글자·음성). 폰·PC 메인이 같이 쓰고, PC(wide)는 지역 칸과 찾기 버튼이 더 있다. */
export default function SearchBox({ wide }: { wide?: boolean }) {
  const { t, language } = useI18n(); const nav = useNavigate(); const [q, setQ] = useState(''); const [note, setNote] = useState(''); const [city, setCity] = useState('')
  const go = (v: string) => { const s = new URLSearchParams(); if (v.trim()) s.set('q', v.trim()); if (city) s.set('city', city); if (s.toString()) nav(`/search?${s}`) }
  const voice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition
    if (!SR) { setNote(t('home.voiceNo')); return }
    const r = new SR(); r.lang = language === 'vi' ? 'vi-VN' : language === 'en' ? 'en-US' : 'ko-KR'
    r.onresult = (e: any) => { const v = e.results?.[0]?.[0]?.transcript ?? ''; setQ(v); go(v) }
    r.onerror = () => setNote(t('home.voiceNo')); r.start()
  }
  const input = <input data-testid="home-search" placeholder={t(wide ? 'home.whatPh' : 'home.ph')} value={q} onChange={(e) => setQ(e.target.value)} />
  return (
    <>
      <form className="sbar" onSubmit={(e) => { e.preventDefault(); go(q) }}>
        {!wide && <span className="s-ic">{Icon.search({ size: 22 })}</span>}
        {wide ? <label className="pc-f pc-f-q"><b>{t('home.what')}</b>{input}</label> : input}
        <button type="button" className="ic" aria-label={t('home.voice')} data-testid="home-voice" onClick={voice}>{Icon.mic({ size: 24 })}</button>
        {wide && <label className="pc-f"><b>{t('home.region')}</b><select data-testid="home-region" value={city} onChange={(e) => setCity(e.target.value)}><option value="">{t('home.regionAll')}</option>{KR_REGIONS.map((r) => <option key={r} value={r}>{krText(r, language)}</option>)}</select></label>}
        <button className={wide ? 'pc-find' : 'sr-only'} data-testid="home-search-btn">{wide ? <>{Icon.search({ size: 20 })}{t('home.find')}</> : t('home.search')}</button>
      </form>
      {note && <p className="hero-note" data-testid="home-note">{note}</p>}
    </>
  )
}
