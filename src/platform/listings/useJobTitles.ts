import { useEffect, useState } from 'react'
import { useRepo } from '../data/provider'
import type { Repo } from '../data/repo'
import { useI18n } from '../i18n'
import { factTitle } from './factsView'

type Row = { id: string; title: string; kind: string }
const HANGUL = /[가-힣]/
const CHUNK = 30 // 서버(api/listing-texts) 한 번에 받는 공고 수
const RETRY_MS = 4000
// 화면을 옮겨 다녀도 같은 제목을 서버에 다시 묻지 않는다(언어 → 원문 → 번역). 물어보는 중·물어본 것은 asked에 남긴다.
const known = new Map<string, Record<string, string>>(); const asked = new Map<string, Set<string>>()

/** 아직 모르는 제목만 30건씩 묻는다. 다른 사람이 번역 중이라 빠진 제목은 4초 뒤 한 번 더. 끝내 없으면 원문으로 두고 새로 열 때 다시 묻는다. */
export async function loadTitles(ask: NonNullable<Repo['translateListingTitles']>, rows: Row[], lang: string, onUpdate: () => void, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<void> {
  const seen = asked.get(lang) ?? new Set<string>(); asked.set(lang, seen); const map = () => known.get(lang) ?? {}
  const need = new Map<string, Row>(); for (const l of rows) { const k = l.title.trim(); if (HANGUL.test(k) && !factTitle(k, lang) && !map()[k] && !seen.has(k) && !need.has(k)) need.set(k, l) }
  if (!need.size) return
  for (const k of need.keys()) seen.add(k)
  for (let turn = 0; turn < 2; turn++) {
    const list = [...need].filter(([k]) => !map()[k]); if (!list.length) break
    if (turn) await wait(RETRY_MS)
    for (let i = 0; i < list.length; i += CHUNK) { const got = await ask(list.slice(i, i + CHUNK).map(([, l]) => l.id), lang).catch(() => ({})); known.set(lang, { ...map(), ...got }); onUpdate() }
  }
  for (const k of need.keys()) if (!map()[k]) seen.delete(k)
}
const listeners = new Set<() => void>()

/** 일자리 제목을 화면 언어로(대표 2026-12-21). 돌려주는 함수: 원문 → 번역(없으면 원문). 한국어 화면·번역 기능 없음·일자리가 아닌 글은 원문 그대로. 목록·메인·관심·지원·검색이 같이 쓴다. */
export function useJobTitles(rows: Row[]): (title: string) => string {
  const repo = useRepo(); const { language } = useI18n(); const [, bump] = useState(0)
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  const jobs = rows.filter((l) => l.kind === 'job'); const key = jobs.map((l) => l.id).join()
  useEffect(() => { const run = repo.translateListingTitles; if (language !== 'ko' && run) void loadTitles(run, jobs, language, () => listeners.forEach((f) => f())) }, [key, language, repo]) // eslint-disable-line react-hooks/exhaustive-deps
  return (s) => factTitle(s.trim(), language) ?? (language === 'ko' ? s : known.get(language)?.[s.trim()] ?? s)
}
