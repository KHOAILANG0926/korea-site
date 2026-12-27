import { useEffect, useState } from 'react'
import { useRepo } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { needsTranslation } from '../../platform/listings/jobWords.mjs'

const known = new Map<string, string>() // `언어\n원문` → 번역(화면을 옮겨도 다시 묻지 않음)

/** 질문·답변 글을 화면 언어로. 돌려주는 tr: 원문 → 번역(없으면 원문), has: 번역된 글이 하나라도 있는지. full = 질문 하나의 답변까지 */
export function useQnaTexts(ids: string[], texts: string[], full = false) {
  const repo = useRepo(); const { language } = useI18n(); const [, bump] = useState(0); const k = (s: string) => `${language}\n${s}`
  const need = texts.filter((s) => s && needsTranslation(s, language) && !known.has(k(s))); const key = need.length ? `${language}|${ids.join()}|${need.length}` : ''
  useEffect(() => {
    if (!key || !repo.translateQna) return
    let on = true
    void repo.translateQna(ids, language, full).then((m) => { for (const [s, v] of Object.entries(m)) known.set(`${language}\n${s}`, v); if (on) bump((n) => n + 1) }, () => undefined) // 실패하면 원문
    return () => { on = false }
  }, [key, repo]) // eslint-disable-line react-hooks/exhaustive-deps
  return { tr: (s: string) => known.get(k(s)) ?? s, has: texts.some((s) => known.has(k(s))) }
}
