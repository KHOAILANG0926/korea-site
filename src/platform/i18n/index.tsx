import { readPref, writePref } from '../data/prefs'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LANGS, MESSAGES, type Lang, type MsgKey } from './messages'

export const COUNTRIES = ['KR', 'VN', 'JP', 'CN', 'US', 'TH', 'PH', 'ID', 'MN', 'UZ'] as const
const KEY = 'gh_settings_v1'
export interface Settings { language: Lang; country: string }

/** 글자 칸 이름: platform 기본 칸(MsgKey) 또는 블록이 registerMessages로 가져온 칸. */
export type TextKey = MsgKey | (string & {})
export function translate(lang: Lang, key: TextKey, vars?: Record<string, string | number>): string {
  const raw = MESSAGES[lang][key] ?? MESSAGES.en[key] ?? MESSAGES.ko[key] ?? key
  return vars ? raw.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : raw
}
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang)
/** 처음 여는 사람은 휴대폰 언어와 상관없이 베트남어(대표 2026-12-24 — 쓰는 사람의 95% 이상이 베트남 사람). 한국어·영어는 위 메뉴에서 고르면 그대로 기억한다. */
export const DEFAULT_SETTINGS: Settings = { language: 'vi', country: 'VN' }
export const regionName = (lang: Lang, code: string) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code } catch { return code } }
export const languageName = (display: Lang, code: Lang) => { try { return new Intl.DisplayNames([display], { type: 'language' }).of(code) ?? code } catch { return code } }

interface Ctx extends Settings { t: (k: TextKey, vars?: Record<string, string | number>) => string; setLanguage: (l: Lang) => void; setCountry: (c: string) => void }
const I18nContext = createContext<Ctx | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(() => {
    { const p = readPref(KEY) as Settings | null; if (p && isLang(p.language) && typeof p.country === 'string') return p }
    return DEFAULT_SETTINGS
  })
  const update = useCallback((n: Settings) => { setS(n); writePref(KEY, n) }, [])
  useEffect(() => { document.documentElement.lang = s.language }, [s.language])
  const value = useMemo<Ctx>(() => ({ ...s, t: (k, v) => translate(s.language, k, v), setLanguage: (language) => update({ ...s, language }), setCountry: (country) => update({ ...s, country }) }), [s, update])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
export function useI18n() { const c = useContext(I18nContext); if (!c) throw new Error('I18nProvider 없음'); return c }
export type { Lang, MsgKey }
export { registerMessages } from './messages'
export { LANGS }
