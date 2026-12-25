import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { reportError } from './errorBus'
import { createLocalRepo } from './localRepo'
import { createSupabaseRepo } from './supabaseRepo'
import type { AuthUser, Repo } from './repo'
import type { Member } from './types'

const env = import.meta.env as Record<string, string | undefined>
/** 환경변수(VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY)가 있으면 전용 DB, 없으면 브라우저 임시 저장(시험용). */
export function createRepo(): Repo {
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) return createSupabaseRepo(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)
  return createLocalRepo(localStorage, sessionStorage)
}

interface Ctx { repo: Repo; version: number; user: AuthUser | null; me: Member | null; ready: boolean }
const RepoContext = createContext<Ctx | null>(null)

export function RepoProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ user: AuthUser | null; me: Member | null; ready: boolean }>({ user: null, me: null, ready: false })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => repo.subscribe(() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setVersion((v) => v + 1), 50) }), [repo])
  useEffect(() => {
    let alive = true
    void (async () => { const user = await repo.session().catch(() => null); const me = user ? await repo.me().catch(() => null) : null; if (alive) setState({ user, me, ready: true }) })()
    return () => { alive = false }
  }, [repo, version])
  useEffect(() => { const beat = () => void repo.heartbeat().catch(() => undefined); beat(); const i = setInterval(beat, 30_000); return () => clearInterval(i) }, [repo, state.user?.id])
  const value = useMemo(() => ({ repo, version, ...state }), [repo, version, state])
  return <RepoContext.Provider value={value}>{children}</RepoContext.Provider>
}
function ctx() { const c = useContext(RepoContext); if (!c) throw new Error('RepoProvider 없음'); return c }
export const useRepo = () => ctx().repo
/** 지금 로그인한 회원(없으면 null). ready=false는 아직 확인 중. */
export const useSession = () => { const { user, me, ready } = ctx(); return { user, me, ready, isAdmin: me?.role === 'admin', isStaff: me?.role === 'staff' || me?.role === 'admin' } }

/** 저장소에서 읽어 온 값. 데이터가 바뀌면(실시간 포함) 자동으로 다시 읽는다. */
/** needsLogin: 로그인 회원 전용 데이터 — 로그아웃 상태면 서버에 묻지 않는다(묻으면 401·권한 없음 안내가 방문자에게 뜸). */
export function useAsync<T>(fn: (repo: Repo) => Promise<T>, deps: readonly unknown[] = [], opts: { needsLogin?: boolean } = {}) {
  const { repo, version, me } = ctx(); const skip = !!opts.needsLogin && !me
  const [s, setS] = useState<{ data: T | undefined; loading: boolean; error: Error | null }>({ data: undefined, loading: true, error: null })
  const fnRef = useRef(fn); fnRef.current = fn
  const run = useCallback(() => {
    let alive = true
    if (skip) { setS({ data: undefined, loading: false, error: null }); return () => { alive = false } }
    fnRef.current(repo).then((data) => { if (alive) setS({ data, loading: false, error: null }) }, (error: Error) => { reportError(error); if (alive) setS((p) => ({ data: p.data, loading: false, error })) })
    return () => { alive = false }
  }, [repo, skip]) // eslint-disable-line react-hooks/exhaustive-deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => run(), [run, version, ...deps])
  /** 못 불러왔을 때 화면의 '다시 시도'가 부른다. */
  const reload = useCallback(() => { setS((p) => ({ data: p.data, loading: true, error: null })); run() }, [run])
  return { ...s, reload }
}
