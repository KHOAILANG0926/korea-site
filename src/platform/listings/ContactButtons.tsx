import { useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import type { Kakao, Zalo } from './contacts'

/** 상세의 연락 버튼 묶음(일자리·생활 공용): Zalo → 카톡 → 나머지(children). 안 적힌 Zalo·카톡은 숨기지 않고 아래에 회색으로 두고, 누르면 되는 방법을 알려 준다(대표 2026-12-24). */
export default function ContactButtons({ zalo, kakao, facebook = '', other, children }: { zalo: Zalo | null; kakao: Kakao | null; facebook?: string; other: 'chat' | 'sms' | 'call' | 'fb' | ''; children: ReactNode }) {
  const { t } = useI18n(); const [hint, setHint] = useState('')
  const copy = (s: string) => { void navigator.clipboard?.writeText(s).catch(() => undefined) }
  const how = t(other === 'chat' ? 'ct.useChat' : other === 'sms' ? 'ct.useSms' : other === 'call' ? 'ct.useCall' : other === 'fb' ? 'ct.useFb' : 'ct.useOther')
  const off = (app: string, id: string) => <button type="button" className="btn jd-none" data-testid={`detail-${id}-none`} onClick={() => setHint(`${t('ct.no', { app })} ${how}`)}>{app} · {t('ct.none')}</button>
  return (
    <>
      {facebook && !hint && <p className="jd-hint" data-testid="contact-fb-note">{t('ct.fbNote')}</p>}
      {hint && <p className="jd-hint" role="status" data-testid="contact-hint">{hint}</p>}
      <div className="jd-actions">
        {zalo && <a className="btn jd-zalo" data-testid="detail-zalo" href={zalo.url} target="_blank" rel="noopener noreferrer" onClick={() => { if (zalo.number) { copy(zalo.number); setHint(t('ct.zaloCopied', { n: zalo.number })) } }}>{t('ct.zalo')}</a>}
        {kakao?.openChat && <a className="btn jd-kakao" data-testid="detail-kakao" href={kakao.openChat} target="_blank" rel="noopener noreferrer">{t('ct.kakao')}</a>}
        {kakao?.id && <button type="button" className="btn jd-kakao" data-testid="detail-kakao-id" onClick={() => { copy(kakao.id); setHint(t('ct.kakaoCopied', { id: kakao.id })) }}>{t('ct.kakaoCopy')}</button>}
        {facebook && <a className="btn jd-fb" data-testid="detail-facebook" href={facebook} target="_blank" rel="noopener noreferrer">{t('ct.fb')}</a>}
        {children}
      </div>
      {(!zalo || !kakao) && <div className="jd-nones">{!zalo && off('Zalo', 'zalo')}{!kakao && off('KakaoTalk', 'kakao')}</div>}
    </>
  )
}
