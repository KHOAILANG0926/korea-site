import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../data/provider'
import { listingRef } from './ref'

/** 관심(하트) 공통 처리: 목록·상세·메인이 같이 쓴다. 로그인 전이면 로그인 화면으로 보낸다. 오류는 호출한 쪽에 넘긴다. */
export function useFavorites() {
  const repo = useRepo(); const { me } = useSession(); const nav = useNavigate()
  const ids = useAsync(async (r) => (me ? r.favoriteIds() : []), [me?.id]).data ?? []
  const has = useCallback((id: string) => ids.includes(listingRef(id)), [ids])
  const toggle = useCallback(async (id: string) => { if (!me) { nav('/auth'); return } await repo.toggleFavorite(listingRef(id)) }, [me, nav, repo])
  return { has, toggle }
}
