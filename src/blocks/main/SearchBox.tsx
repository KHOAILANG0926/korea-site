import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../platform/ui/icons'
import { useI18n } from '../../platform/i18n'

/** 메인 통합 검색 칸(글자·음성). 폰·PC 메인이 같이 쓰고, PC(wide)는 글자 칸과 찾기 버튼만 있다(대표 2026-12-25 '메인정리'). */
export default function SearchBox({ wide }: { wide?: boolean }) {
  const { t, language } = useI18n(); const nav = useNavigate(); const [q, setQ] = useState(''); const [note, setNote] = useState('')
  const go = (v: string) => { if (v.trim()) nav(`/search?${new URLSearchParams({ q: v.trim() })}`) }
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
        <span className="s-ic">{Icon.search({ size: 22 })}</span>
        {input}
        {!wide && <button type="button" className="ic" aria-label={t('home.voice')} data-testid="home-voice" onClick={voice}>{Icon.mic({ size: 24 })}</button>}
        <button className={wide ? 'pc-find' : 'sr-only'} data-testid="home-search-btn">{t(wide ? 'home.find' : 'home.search')}</button>
      </form>
      {note && <p className="hero-note" data-testid="home-note">{note}</p>}
    </>
  )
}
