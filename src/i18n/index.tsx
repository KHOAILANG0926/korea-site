import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { LANGS, MESSAGES, type Lang, type MsgKey } from './messages'

export const COUNTRIES = ['KR', 'VN', 'JP', 'CN', 'US', 'TH', 'PH', 'ID', 'MN', 'UZ'] as const
const KEY = 'gh_settings_v1'
export interface Settings { language: Lang; country: string }

export function translate(lang: Lang, key: MsgKey, vars?: Record<string, string | number>): string {
  const raw = MESSAGES[lang][key] ?? MESSAGES.en[key] ?? MESSAGES.ko[key] ?? key
  return vars ? raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : raw
}
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang)
/** 언어는 브라우저 언어에서, 나라는 언어와 상관없이 따로 고른다. */
export function defaultSettings(navLang = 'ko'): Settings {
  const l = navLang.slice(0, 2).toLowerCase()
  return { language: isLang(l) ? l : 'en', country: l === 'vi' ? 'VN' : l === 'ko' ? 'KR' : 'US' }
}
export const regionName = (lang: Lang, code: string) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code } catch { return code } }
export const languageName = (display: Lang, code: Lang) => { try { return new Intl.DisplayNames([display], { type: 'language' }).of(code) ?? code } catch { return code } }

interface Ctx extends Settings { t: (k: MsgKey, vars?: Record<string, string | number>) => string; setLanguage: (l: Lang) => void; setCountry: (c: string) => void }
const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) { const p = JSON.parse(raw); if (isLang(p.language) && typeof p.country === 'string') return p } } catch { /* 무시 */ }
    return defaultSettings(typeof navigator !== 'undefined' ? navigator.language : 'ko')
  })
  const update = useCallback((n: Settings) => { setS(n); try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* 무시 */ } document.documentElement.lang = n.language }, [])
  const value = useMemo<Ctx>(() => ({ ...s, t: (k, v) => translate(s.language, k, v), setLanguage: (language) => update({ ...s, language }), setCountry: (country) => update({ ...s, country }) }), [s, update])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
export function useI18n() { const c = useContext(I18nContext); if (!c) throw new Error('I18nProvider 없음'); return c }
export type { Lang, MsgKey }
export { LANGS }
