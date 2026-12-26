import { useEffect, useState } from 'react'
import { useRepo } from '../data/provider'
import type { Repo } from '../data/repo'
import { useI18n } from '../i18n'
import { factTitle } from './factsView'
import { cardWords, needsTranslation } from './jobWords.mjs'

type Row = { id: string; title: string; kind: string; attrs?: Record<string, unknown> }
const CHUNK = 30 // 서버(api/listing-texts) 한 번에 받는 공고 수
const RETRY_MS = 4000
// 화면을 옮겨 다녀도 같은 제목을 서버에 다시 묻지 않는다(언어 → 원문 → 번역). 물어보는 중·물어본 것은 asked에 남긴다.
const known = new Map<string, Record<string, string>>(); const asked = new Map<string, Set<string>>()

/** 아직 모르는 제목만 30건씩 묻는다. 다른 사람이 번역 중이라 빠진 제목은 4초 뒤 한 번 더. 끝내 없으면 원문으로 두고 새로 열 때 다시 묻는다. */
export async function loadTitles(ask: NonNullable<Repo['translateListingTitles']>, rows: Row[], lang: string, onUpdate: () => void, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<void> {
  const seen = asked.get(lang) ?? new Set<string>(); asked.set(lang, seen); const map = () => known.get(lang) ?? {}
  const need = new Map<string, Row>(); for (const l of rows) for (const k of cardWords(l)) if (needsTranslation(k, lang) && !factTitle(k, lang) && !map()[k] && !seen.has(k) && !need.has(k)) need.set(k, l)
  if (!need.size) return
  for (const k of need.keys()) seen.add(k)
  for (let turn = 0; turn < 2; turn++) {
    const list = [...need].filter(([k]) => !map()[k]); if (!list.length) break
    if (turn) await wait(RETRY_MS)
    const ids = [...new Set(list.map(([, l]) => l.id))]
    for (let i = 0; i < ids.length; i += CHUNK) { const got = await ask(ids.slice(i, i + CHUNK), lang).catch(() => ({})); known.set(lang, { ...map(), ...got }); onUpdate() }
  }
  for (const k of need.keys()) if (!map()[k]) seen.delete(k)
}
const listeners = new Set<() => void>()

/** 글 제목(과 생활 글의 물건 상태·분류)을 화면 언어로(대표 2026-12-21, 2026-12-26 '한국어인데 왜 번역이 안 돼 있냐' — 한국어 화면과 방·중고·상점도). 돌려주는 함수: 원문 → 번역(없으면 원문). 목록·메인·관심·지원·검색·대화가 같이 쓴다. */
export function useJobTitles(rows: Row[]): (title: string) => string {
  const repo = useRepo(); const { language } = useI18n(); const [, bump] = useState(0)
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  const key = rows.map((l) => l.id).join()
  useEffect(() => { const run = repo.translateListingTitles; if (run) void loadTitles(run, rows, language, () => listeners.forEach((f) => f())) }, [key, language, repo]) // eslint-disable-line react-hooks/exhaustive-deps
  return (s) => factTitle(s.trim(), language) ?? known.get(language)?.[s.trim()] ?? s
}
