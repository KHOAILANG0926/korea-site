import type { Member } from '../data/types'

/** 회원 사진(없으면 이름 첫 글자 기본 아바타). 모든 서비스가 같은 부품을 쓴다. */
export default function Avatar({ member, size = 40 }: { member: Pick<Member, 'nickname' | 'avatarUrl'> | null; size?: number }) {
  const st = { width: size, height: size, fontSize: Math.round(size * 0.42) }
  return member?.avatarUrl
    ? <img className="pf-avatar" style={st} src={member.avatarUrl} alt={member.nickname} data-testid="avatar-img" />
    : <span className="pf-avatar pf-avatar--none" style={st} aria-hidden>{(member?.nickname ?? '?').slice(0, 1).toUpperCase()}</span>
}
