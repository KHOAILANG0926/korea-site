-- B07 푸시 알림(웹 푸시). 앱을 닫아도 새 메시지를 휴대폰·PC 알림으로 받는다.
-- 구독(브라우저 주소·암호 열쇠)은 회원 자신만 저장·삭제하고, 보내기는 서버(service_role)만 한다. 같은 메시지는 한 번만 보낸다.

-- 알림 글 한 곳: 메인 알림(notices)과 푸시가 같은 문구를 쓴다(첨부 이름·일정 내용은 넣지 않음).
create function public.message_notice_text(msg public.messages) returns text language sql stable security definer set search_path = public as $$
  select left(coalesce((select nickname from public.profiles where id = msg.sender_id), '') || ': ' ||
    case msg.kind when 'image' then '사진을 보냈어요' when 'video' then '동영상을 보냈어요' when 'file' then '파일을 보냈어요' when 'voice' then '음성 메시지를 보냈어요' when 'appointment' then '일정을 제안했어요' when 'call' then '통화 기록' else msg.body end, 80)
$$;
revoke all on function public.message_notice_text(public.messages) from public, anon, authenticated;
create or replace function public.on_message_created() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notices (member_id, text, link)
  select tm.member_id, public.message_notice_text(new), '/chat/' || new.thread_id
    from public.thread_members tm where tm.thread_id = new.thread_id and tm.member_id <> new.sender_id;
  update public.thread_members set last_read_at = new.created_at where thread_id = new.thread_id and member_id = new.sender_id;
  return new;
end $$;

create table public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  member_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_member_idx on public.push_subscriptions (member_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated using (member_id = auth.uid());

-- 구독 저장: 같은 브라우저(주소)를 다른 회원이 쓰다 바꿔 로그인하면 그 주소는 지금 회원 것이 된다(앞 회원 알림이 이 기기로 가지 않게).
create function public.save_push_subscription(ep text, k text, a text) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.push_subscriptions(endpoint, member_id, p256dh, auth) values (ep, auth.uid(), k, a)
    on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
revoke all on function public.save_push_subscription(text,text,text) from public, anon;
grant execute on function public.save_push_subscription(text,text,text) to authenticated;

-- 보낸 메시지 기록: 같은 메시지로 푸시를 두 번 보내지 않는다(보낸 사람이 같은 요청을 되풀이해도).
create table public.push_sent (
  message_id bigint primary key references public.messages(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- 보낼 곳: 서버가 로그인 확인한 보낸 사람(uid)의 메시지일 때만, 처음 한 번만. 받는 사람 = 같은 대화방의 다른 참여자(서로 차단 제외)의 구독.
create function public.push_targets(m bigint, uid uuid) returns table(endpoint text, p256dh text, auth text, body text, link text)
language plpgsql security definer set search_path = public as $$
declare msg public.messages; n int;
begin
  select * into msg from public.messages where id = m;
  if not found or msg.sender_id is distinct from uid then raise exception 'forbidden'; end if;
  if msg.deleted_at is not null then return; end if;
  insert into public.push_sent(message_id) values (m) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  return query select s.endpoint, s.p256dh, s.auth, public.message_notice_text(msg), '/chat/' || msg.thread_id
    from public.thread_members tm join public.push_subscriptions s on s.member_id = tm.member_id
    where tm.thread_id = msg.thread_id and tm.member_id <> msg.sender_id and not public.is_blocked(msg.sender_id, tm.member_id);
end $$;
-- 만료된 구독(푸시 서비스가 404·410) 정리
create function public.push_drop(ep text) returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = ep
$$;
revoke all on function public.push_targets(bigint,uuid), public.push_drop(text) from public, anon, authenticated;
grant execute on function public.push_targets(bigint,uuid), public.push_drop(text) to service_role;
