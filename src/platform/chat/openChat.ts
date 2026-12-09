import type { NavigateFunction } from 'react-router-dom'
import type { Repo } from '../data/repo'

/** 상세 화면·사람 목록에서 "대화하기": 상대와의 대화를 열고(없으면 만들고) 대화 화면으로 이동. 서비스끼리 chat 블록을 직접 부르지 않는다. */
export async function openChat(repo: Repo, nav: NavigateFunction, otherId: string, kind: 'dm' | 'job' | 'trade' = 'dm', ref: string | null = null) {
  const id = await repo.openDirect(otherId, kind, ref)
  nav(`/chat/${id}`)
}
