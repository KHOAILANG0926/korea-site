-- 광장 대화방(대표 2026-12-27 "대화방으로 들어가기"): 광장 그림을 누르면 모두가 함께 쓰는 방 하나로 들어간다.
-- 방장이 없어(created_by 비움) 아무도 남을 내보내거나 방을 가질 수 없다. 읽기·쓰기·참여 권한은 기존 그룹 대화방 규칙 그대로다.
insert into public.threads (id, kind, title, ref) values ('00000000-0000-4000-8000-000000000b05', 'group', '광장', 'plaza') on conflict (id) do nothing;

-- 새 글마다 모두에게 가던 알림(앱 안 알림·푸시)은 이 방만 보내지 않는다. 그 밖의 내용은 20261220000000_chat_push와 같다.
create or replace function public.on_message_created() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notices (member_id, text, link)
  select tm.member_id, public.message_notice_text(new), '/chat/' || new.thread_id
    from public.thread_members tm where tm.thread_id = new.thread_id and tm.member_id <> new.sender_id and new.thread_id <> '00000000-0000-4000-8000-000000000b05';
  update public.thread_members set last_read_at = new.created_at where thread_id = new.thread_id and member_id = new.sender_id;
  return new;
end $$;

create or replace function public.push_targets(m bigint, uid uuid) returns table(endpoint text, p256dh text, auth text, body text, link text)
language plpgsql security definer set search_path = public as $$
declare msg public.messages; n int;
begin
  select * into msg from public.messages where id = m;
  if not found or msg.sender_id is distinct from uid then raise exception 'forbidden'; end if;
  if msg.deleted_at is not null or msg.thread_id = '00000000-0000-4000-8000-000000000b05' then return; end if;
  insert into public.push_sent(message_id) values (m) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  return query select s.endpoint, s.p256dh, s.auth, public.message_notice_text(msg), '/chat/' || msg.thread_id
    from public.thread_members tm join public.push_subscriptions s on s.member_id = tm.member_id
    where tm.thread_id = msg.thread_id and tm.member_id <> msg.sender_id and not public.is_blocked(msg.sender_id, tm.member_id);
end $$;
