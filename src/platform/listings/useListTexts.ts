import { useEffect, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import type { Listing } from '../data/types'
import { workDays } from './jobInfo'

const HANGUL = /[가-힣]/
const CHUNK = 30 // 서버(api/listing-texts) 한 번에 받는 공고 수

/** 목록 카드 글(제목·지역·근무요일)을 내 표시 언어로(대표 2026-12-18 '베트남어가 메인'). 한국어 화면이거나 번역 기능이 없으면 원문 그대로.
 *  보이는 공고를 30건씩 묶어 서버에 한 번씩만 묻고(같은 공고는 다시 묻지 않음), 번역 중이라 빠진 글은 4초 뒤 한 번 더 묻는다. 돌려주는 함수: 원문 → 번역(없으면 원문). */
export function useListTexts(items: Pick<Listing, 'id' | 'title' | 'city' | 'desc'>[], language: string): (s: string) => string {
  const repo = useRepo(); const [map, setMap] = useState<Record<string, string>>({}); const asked = useRef<{ lang: string; ids: Set<string> }>({ lang: '', ids: new Set() })
  const key = items.map((l) => l.id).join(',')
  useEffect(() => {
    if (asked.current.lang !== language) { asked.current = { lang: language, ids: new Set() }; setMap({}) }
    const run = repo.translateListingTexts
    if (language === 'ko' || !run) return
    const need = items.filter((l) => !asked.current.ids.has(l.id) && HANGUL.test(`${l.title} ${l.city ?? ''} ${workDays(l.desc ?? '')}`))
    if (!need.length) return
    need.forEach((l) => asked.current.ids.add(l.id))
    let off = false
    const ask = async (list: typeof need) => {
      const got: Record<string, string> = {}
      for (let i = 0; i < list.length; i += CHUNK) {
        const part = await run(list.slice(i, i + CHUNK).map((l) => l.id), language).catch(() => ({} as Record<string, string>))
        Object.assign(got, part); if (!off) setMap((m) => ({ ...m, ...part }))
      }
      return got
    }
    void (async () => {
      const got = await ask(need)
      const missing = need.filter((l) => HANGUL.test(l.title) && !got[l.title.trim()])
      if (missing.length && !off) { await new Promise((r) => setTimeout(r, 4000)); if (!off) await ask(missing) }
    })()
    return () => { off = true }
  }, [key, language]) // eslint-disable-line react-hooks/exhaustive-deps
  return (s: string) => map[s.trim()] ?? s
}
