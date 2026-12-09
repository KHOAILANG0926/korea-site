// 공통 실시간 연결 한 곳. 일반 대화·알림(DB 변경), 광장 접속자(presence), 통화 신호(broadcast)가 모두 이것을 쓴다.
// 구현 2개: 브라우저 탭 사이(시험 모드) / Supabase Realtime(실제). 새 실시간 기능은 이 인터페이스만 쓴다.
import type { SupabaseClient } from '@supabase/supabase-js'
import { reportError } from './errorBus'

export interface Realtime {
  /** 같은 주제를 듣는 다른 접속자에게 보낸다(보낸 사람 자신은 받지 않음). */
  send(topic: string, event: string, payload: unknown): void
  on(topic: string, event: string, fn: (payload: any) => void): () => void
  /** 이 주제에 "나(key)"가 접속 중임을 알린다. 반환값을 부르면 접속 해제. */
  track(topic: string, key: string): () => void
  /** 접속 중인 key 목록이 바뀔 때마다 알려 준다. */
  presence(topic: string, fn: (keys: string[]) => void): () => void
  /** DB 표 변경(실시간). 시험 모드에서는 저장소가 직접 알리므로 아무 일도 하지 않는다. */
  changes(tables: readonly string[], fn: () => void): () => void
}

type Handlers = Map<string, Set<(p: any) => void>>
/** 받는 쪽 하나가 터져도 나머지 받는 쪽과 연결은 계속된다. */
export function emit<T>(set: Set<(p: T) => void> | undefined, payload: T) { set?.forEach((f) => { try { f(payload) } catch (e) { reportError(e) } }) }
const add = <T,>(m: Map<string, Set<T>>, k: string, v: T) => { let s = m.get(k); if (!s) m.set(k, (s = new Set())); s.add(v); return () => { s!.delete(v) } }

/** 시험 모드: 같은 브라우저의 탭끼리. */
export function createLocalRealtime(): Realtime {
  type Topic = { ch: BroadcastChannel; handlers: Handlers; keys: Map<string, number>; mine: Set<string>; watchers: Set<(k: string[]) => void> }
  const topics = new Map<string, Topic>()
  const notify = (t: Topic) => emit(t.watchers, [...t.keys.keys()])
  const get = (name: string): Topic => {
    let t = topics.get(name); if (t) return t
    const ch = new BroadcastChannel('gh-rt-' + name)
    const nt: Topic = { ch, handlers: new Map(), keys: new Map(), mine: new Set(), watchers: new Set() }
    ch.onmessage = (e: MessageEvent) => {
      const m = e.data
      if (m.k === 'msg') emit(nt.handlers.get(m.event), m.payload)
      else if (m.k === 'here') { nt.keys.set(m.key, 1); notify(nt) }
      else if (m.k === 'bye') { nt.keys.delete(m.key); notify(nt) }
      else if (m.k === 'hello') nt.mine.forEach((key) => ch.postMessage({ k: 'here', key }))
    }
    topics.set(name, nt); return nt
  }
  return {
    send: (topic, event, payload) => get(topic).ch.postMessage({ k: 'msg', event, payload }),
    on: (topic, event, fn) => add(get(topic).handlers, event, fn),
    track(topic, key) { const t = get(topic); t.mine.add(key); t.ch.postMessage({ k: 'here', key }); return () => { t.mine.delete(key); t.ch.postMessage({ k: 'bye', key }) } },
    presence(topic, fn) { const t = get(topic); t.watchers.add(fn); t.ch.postMessage({ k: 'hello' }); fn([...t.keys.keys(), ...t.mine]); return () => { t.watchers.delete(fn) } },
    changes: () => () => undefined,
  }
}

/** 실제: Supabase Realtime. 주제마다 채널 1개를 만들어 재사용한다(연결이 늘지 않게). */
export function createSupabaseRealtime(sb: SupabaseClient): Realtime {
  type Topic = { ch: ReturnType<SupabaseClient['channel']>; handlers: Handlers; watchers: Set<(k: string[]) => void>; tracked: Map<string, number>; ready: boolean; was?: boolean; queue: (() => void)[] }
  const topics = new Map<string, Topic>()
  const keysOf = (t: Topic) => Object.values(t.ch.presenceState() as Record<string, { key?: string }[]>).flatMap((ms) => ms.map((m) => m.key).filter((k): k is string => !!k))
  const get = (name: string): Topic => {
    let t = topics.get(name); if (t) return t
    const nt = { handlers: new Map(), watchers: new Set(), tracked: new Map(), ready: false, queue: [] } as unknown as Topic
    nt.ch = sb.channel(name, { config: { private: true, broadcast: { self: false }, presence: { key: crypto.randomUUID() } } })
      .on('broadcast', { event: '*' }, (m: { event: string; payload: unknown }) => emit(nt.handlers.get(m.event), m.payload))
      .on('presence', { event: 'sync' }, () => { emit(nt.watchers, keysOf(nt)) })
    nt.ch.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') { const again = nt.was; nt.ready = nt.was = true; if (again) nt.tracked.forEach((_, key) => void nt.ch.track({ key }).catch(reportError)); nt.queue.splice(0).forEach((f) => f()) } // 끊겼다 다시 붙으면 접속 표시 복구
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') nt.ready = false // 다시 붙을 때까지 보내기는 대기열에
    })
    topics.set(name, nt); return nt
  }
  const when = (t: Topic, f: () => void) => { if (t.ready) f(); else if (t.queue.length < 100) t.queue.push(f) }
  return {
    send(topic, event, payload) { const t = get(topic); when(t, () => void t.ch.send({ type: 'broadcast', event, payload }).catch(reportError)) },
    on: (topic, event, fn) => add(get(topic).handlers, event, fn),
    track(topic, key) {
      const t = get(topic); let live = true
      t.tracked.set(key, 1); when(t, () => { if (live) void t.ch.track({ key }).catch(reportError) })
      return () => { live = false; t.tracked.delete(key); void t.ch.untrack().catch(reportError) }
    },
    presence(topic, fn) { const t = get(topic); t.watchers.add(fn); return () => { t.watchers.delete(fn) } },
    changes(tables, fn) {
      let c = sb.channel('gh-changes-' + Math.random().toString(36).slice(2))
      for (const table of tables) c = c.on('postgres_changes', { event: '*', schema: 'public', table }, fn)
      c.subscribe(); return () => { void sb.removeChannel(c) }
    },
  }
}

/** 통화 신호: 대화방(thread) 하나가 주제 하나. 위 실시간 연결을 그대로 쓴다. */
export function threadTopic(threadId: string) { return `thread:${threadId}` }
