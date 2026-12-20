// 정기 수집(Supabase 함수 work24-tick의 본체) 시험: 가짜 고용24·가짜 DB·가짜 등록 입구로 한 번 실행을 그대로 돌린다(네트워크 없음).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { runTask, ingestClient } from '../../supabase/functions/_shared/collector.js'

const fx = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8')
const page = (lines: string) => lines.split('\n').filter(Boolean).map((l) => `<td>${l}</td>`).join('')
const A = 'K171112612140061', B = 'K180112612140044', C = 'K100000000000001', D = 'K100000000000002'
const DETAIL: Record<string, string> = { [A]: page(fx('work24-K171112612140061.txt')), [B]: page(fx('work24-K180112612140044.txt')), [C]: fx('work24-closed.html') }
const listHtml = (ids: string[]) => ids.map((id) => `<a href="?wantedAuthNo=${id}&x">x</a>`).join('')

function world(opts: { list?: string[]; registered?: string[]; open?: string[]; state?: object } = {}) {
  const calls: string[] = []; const sent: any[] = []; const queue = new Map<string, { status: string; tries: number }>(); const finished: any[] = []
  let clock = 0
  const fetch = async (url: string) => {
    calls.push(url)
    if (url.includes('retriveDtlEmpSrchList')) { const p = Number(/pageIndex=(\d+)/.exec(url)![1]); return new Response(p === 1 ? listHtml(opts.list ?? []) : '') }
    const id = /wantedAuthNo=(K\w+)/.exec(url)?.[1] ?? ''
    return DETAIL[id] ? new Response(DETAIL[id]) : new Response('', { status: 500 })
  }
  const state = { task: '', enabled: true, day_kst: null, day_count: 0, daily_cap: 150, per_run: 40, list_pages: 3, retry_max: 50, ...opts.state }
  const store = {
    claim: async (task: string) => ({ ...state, task }),
    finish: async (task: string, _s: string, log: any, day: any) => { finished.push({ task, log, day }) },
    enqueue: async (ids: string[]) => { let n = 0; for (const id of ids) if (!queue.has(id)) { queue.set(id, { status: 'pending', tries: 0 }); n++ } return n },
    pending: async (n: number) => [...queue].filter(([, v]) => v.status === 'pending').slice(0, n).map(([k]) => k),
    mark: async (ids: string[], status: string) => { for (const id of ids) queue.get(id)!.status = status },
    fail: async (ids: string[]) => { for (const id of ids) { const q = queue.get(id)!; q.tries++; if (q.tries >= 3) q.status = 'failed' } },
    openIds: async () => opts.open ?? [],
  }
  const ingest = {
    check: async (ids: string[]) => ids.filter((x) => (opts.registered ?? []).includes(x)),
    send: async (items: any[]) => { sent.push(...items); return { received: items.length, inserted: items.length, published: items.length, hidden: 0, closed: items.filter((i) => i.status === 'closed').length, changed: 0 } },
    retry: async () => ({ picked: 0, located: 0, not_found: 0 }),
  }
  const d = { store, ingest, fetch, sleep: async (ms: number) => { clock += ms }, now: () => Date.UTC(2026, 11, 18, 3) + clock, budgetMs: 120000 }
  return { d, calls, sent, queue, finished }
}

describe('정기 수집 — 신규(discover)', () => {
  it('목록의 새 번호만 대기열에 넣고 상세를 읽어 등록 입구로 보낸다(이미 등록한 번호·출처에서 없어진 번호 제외)', async () => {
    const w = world({ list: [A, B, C, D], registered: [D] })
    const log: any = await runTask('work24_discover', w.d)
    expect(log.queued).toBe(3); expect(log.known).toBe(1)
    expect(w.sent.map((x) => x.source_id)).toEqual([A, B]); expect(w.sent[0].company).toBe('송암정밀')
    expect(w.queue.get(A)!.status).toBe('sent'); expect(w.queue.get(C)!.status).toBe('gone')
    expect(w.finished[0].day).toEqual({ day_kst: '20261218', day_count: 3 })
    // 다른 정보제공처·외부 주소는 부르지 않는다: 고용24 목록·상세만
    expect(w.calls.every((u) => u.startsWith('https://www.work24.go.kr/'))).toBe(true)
  })
  it('하루 상한을 넘겨 넣지 않는다', async () => {
    const w = world({ list: [A, B, C], state: { day_kst: '20261218', day_count: 149 } })
    const log: any = await runTask('work24_discover', w.d)
    expect(log.queued).toBe(1); expect(w.finished[0].day.day_count).toBe(150)
  })
  it('날이 바뀌면 하루 개수를 새로 센다', async () => {
    const w = world({ list: [A], state: { day_kst: '20261217', day_count: 150 } })
    expect((await runTask('work24_discover', w.d) as any).queued).toBe(1)
  })
  it('상세 읽기 실패는 실패 횟수만 올리고 대기열에 남긴다', async () => {
    const w = world({ list: [D] })
    const log: any = await runTask('work24_discover', w.d)
    expect(log.failed).toBe(1); expect(w.queue.get(D)).toEqual({ status: 'pending', tries: 1 })
  })
  it('등록 입구가 실패하면 보낸 번호를 sent로 바꾸지 않는다', async () => {
    const w = world({ list: [A] }); w.d.ingest.send = async () => { throw new Error('등록 입구 HTTP 503') }
    const log: any = await runTask('work24_discover', w.d)
    expect(log.send_error).toMatch(/503/); expect(w.queue.get(A)!.status).toBe('pending')
  })
  it('남은 시간이 모자라면 상세를 더 읽지 않고 끝낸다(다음 실행이 이어받음)', async () => {
    const ids = Array.from({ length: 80 }, (_, i) => `K2000000000000${String(i).padStart(2, '0')}`)
    const w = world({ list: ids, state: { per_run: 200 } })
    const log: any = await runTask('work24_discover', w.d)
    expect(log.read).toBeLessThan(80); expect(log.read).toBeGreaterThan(40); expect(log.ms).toBeLessThanOrEqual(120000)
  })
})

describe('정기 수집 — 다시 확인(recheck)', () => {
  it('공개 공고를 다시 읽어 그대로인 것은 다시 보내고 없어진 것은 출처 마감으로 보낸다', async () => {
    const w = world({ open: [A, B, C, A] })
    const log: any = await runTask('work24_recheck', w.d)
    expect(log.open).toBe(4); expect(log.alive).toBe(2); expect(log.gone).toBe(1)
    expect(w.sent.find((x) => x.source_id === C)).toEqual({ source: 'work24', source_id: C, status: 'closed' })
    expect(log.retry).toBeTruthy()
  })
  it('절반 넘게 없어지면 출처 장애로 보고 마감하지 않는다', async () => {
    DETAIL.K100000000000003 = DETAIL[C]; DETAIL.K100000000000004 = DETAIL[C]
    const w = world({ open: [A, C, 'K100000000000003', 'K100000000000004'] })
    const log: any = await runTask('work24_recheck', w.d)
    expect(log.abort).toMatch(/출처 장애/); expect(w.sent).toEqual([])
  })
})

describe('정기 수집 — 실행 관리', () => {
  it('꺼져 있거나 실행 중이면 아무것도 하지 않는다', async () => {
    const w = world({ list: [A] }); w.d.store.claim = async () => null as any
    expect(await runTask('work24_discover', w.d)).toEqual({ skipped: '꺼져 있거나 이미 실행 중' }); expect(w.calls).toEqual([])
  })
  it('도중 오류도 기록을 남긴다', async () => {
    const w = world(); w.d.store.openIds = async () => { throw new Error('공개 공고 조회 HTTP 500') }
    const log: any = await runTask('work24_recheck', w.d)
    expect(log.error).toMatch(/500/); expect(w.finished[0].log.error).toMatch(/500/)
  })
  it('모르는 작업 이름은 거절', async () => { await expect(runTask('x', world().d)).rejects.toThrow() })
})

describe('등록 입구 호출', () => {
  it('번호 확인·50건 묶음 등록·인증 머리글', async () => {
    const seen: any[] = []
    const f = async (url: string, init: any) => { seen.push({ url, init: { ...init, body: JSON.parse(init.body) } }); const b = JSON.parse(init.body); return new Response(JSON.stringify(b.check ? { known: [b.check.ids[0]] } : { received: b.items.length, inserted: 1 })) }
    const c = ingestClient('https://x.example/', 'tok', f as any)
    expect(await c.check([A, B])).toEqual([A])
    const t = await c.send(Array.from({ length: 120 }, () => ({})))
    expect(t.received).toBe(120); expect(t.inserted).toBe(3)
    expect(seen.every((s) => s.url === 'https://x.example/api/ingest' && s.init.headers.Authorization === 'Bearer tok')).toBe(true)
  })
  it('실패 응답은 예외', async () => {
    const c = ingestClient('https://x', 't', (async () => new Response('{"error":"unauthorized"}', { status: 401 })) as any)
    await expect(c.check([A])).rejects.toThrow(/401/)
  })
})
