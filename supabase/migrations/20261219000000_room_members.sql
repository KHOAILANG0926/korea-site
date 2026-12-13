-- 그룹 대화방 관리(#65 4번): 방장(created_by) 강퇴·강퇴된 사람 재참여 차단, 친구 초대.
-- 회원은 함수로만 강퇴·초대한다(참여자 표 직접 쓰기 권한은 늘리지 않음). 방장이 다시 초대하면 강퇴가 풀린다.
create table public.room_bans (
  thread_id uuid not null references public.threads(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  banned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (thread_id, member_id)
);
alter table public.room_bans enable row level security;
revoke all on public.room_bans from anon, authenticated;
grant select on public.room_bans to authenticated;
create policy room_bans_read on public.room_bans for select to authenticated using (
  member_id = auth.uid() or exists (select 1 from public.threads t where t.id = thread_id and t.created_by = auth.uid()));

-- 스스로 참여: 공개 그룹이고 강퇴되지 않았을 때만.
drop policy tm_join_group on public.thread_members;
create policy tm_join_group on public.thread_members for insert to authenticated with check (
  member_id = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and t.kind = 'group')
  and not exists (select 1 from public.room_bans b where b.thread_id = thread_members.thread_id and b.member_id = auth.uid()));

-- 강퇴: 그룹 방장만, 자기 자신은 안 됨. 참여를 지우고 재참여를 막고 알린다.
create function public.kick_member(t uuid, who uuid) returns void language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select * into th from public.threads where id = t;
  if not found or th.kind <> 'group' or th.created_by is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if who = auth.uid() then raise exception 'cannot_kick_self'; end if;
  if public.is_suspended() then raise exception 'suspended'; end if;
  delete from public.thread_members where thread_id = t and member_id = who;
  if not found then raise exception 'not_member'; end if;
  insert into public.room_bans (thread_id, member_id, banned_by) values (t, who, auth.uid()) on conflict do nothing;
  insert into public.notices (member_id, text, link) values (who, left('"' || th.title || '" 대화방에서 나가게 되었어요', 80), null);
end $$;

-- 초대: 그 그룹 참여자가 서로 친구(수락)인 사람만. 차단 관계·정지 회원은 안 됨. 강퇴된 사람은 방장만 다시 초대(초대하면 강퇴 해제).
create function public.invite_to_room(t uuid, who uuid) returns void language plpgsql security definer set search_path = public as $$
declare th public.threads; nick text;
begin
  select * into th from public.threads where id = t;
  if not found or th.kind <> 'group' or not public.is_member(t) then raise exception 'forbidden'; end if;
  if public.is_suspended() then raise exception 'suspended'; end if;
  if not exists (select 1 from public.friends f where f.status = 'accepted'
                 and ((f.a_id = auth.uid() and f.b_id = who) or (f.a_id = who and f.b_id = auth.uid()))) then raise exception 'not_friend'; end if;
  if public.is_blocked(auth.uid(), who) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.room_bans b where b.thread_id = t and b.member_id = who) then
    if th.created_by is distinct from auth.uid() then raise exception 'banned'; end if;
    delete from public.room_bans where thread_id = t and member_id = who;
  end if;
  insert into public.thread_members (thread_id, member_id) values (t, who) on conflict do nothing;
  if not found then raise exception 'already_member'; end if;
  select nickname into nick from public.profiles where id = auth.uid();
  insert into public.notices (member_id, text, link) values (who, left(coalesce(nick, '') || ': "' || th.title || '" 대화방에 초대했어요', 80), '/chat/' || t);
end $$;
revoke all on function public.kick_member(uuid, uuid), public.invite_to_room(uuid, uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid), public.invite_to_room(uuid, uuid) to authenticated;
