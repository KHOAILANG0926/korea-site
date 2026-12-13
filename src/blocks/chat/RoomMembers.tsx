// 그룹 대화방 참여자 관리: 방장 표시·강퇴(방장만)·친구 초대·나가기. 권한 판정은 저장소(DB 함수)가 하고 화면은 단추만 보인다.
import { useState } from 'react'
import { useAsync, useRepo } from '../../platform/data/provider'
import type { Member, Thread } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'

export default function RoomMembers({ thread, members, meId, act, onLeave }: { thread: Thread; members: Member[]; meId: string; act: (p: Promise<unknown>) => void; onLeave: () => void }) {
  const { t } = useI18n(); const repo = useRepo()
  const friends = useAsync((r) => r.friends(), [members.length])
  const [pick, setPick] = useState('')
  const owner = thread.createdBy ?? null; const iOwn = owner === meId
  const candidates = (friends.data ?? []).filter((f) => f.status === 'accepted' && !members.some((m) => m.id === f.member.id))
  return (
    <div className="cm-members" data-testid="room-members">
      <ul>
        {members.map((m) => (
          <li key={m.id} data-testid="room-member">
            <span className="cm-av" aria-hidden>{m.nickname.slice(0, 1)}</span>{m.nickname}
            {m.id === owner && <span className="cm-tag" data-testid="room-owner">{t('chat.owner')}</span>}
            {iOwn && m.id !== meId && <button type="button" data-testid="member-kick" onClick={() => { if (window.confirm(t('chat.kickConfirm', { n: m.nickname }))) act(repo.kickMember(thread.id, m.id)) }}>{t('chat.kick')}</button>}
          </li>
        ))}
      </ul>
      <div className="row">
        {candidates.length > 0 && (
          <>
            <select data-testid="invite-pick" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t('chat.invite')}>
              <option value="">{t('chat.invitePick')}</option>
              {candidates.map((f) => <option key={f.member.id} value={f.member.id}>{f.member.nickname}</option>)}
            </select>
            <button type="button" data-testid="invite-send" disabled={!pick} onClick={() => { act(repo.inviteToRoom(thread.id, pick)); setPick('') }}>{t('chat.invite')}</button>
          </>
        )}
        <button type="button" onClick={onLeave}>{t('chat.leave')}</button>
      </div>
    </div>
  )
}
