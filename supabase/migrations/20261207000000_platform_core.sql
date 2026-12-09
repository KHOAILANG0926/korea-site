-- 한국·글로벌 플랫폼 공통(core) 표 + 접근 규칙(RLS). JOBI와 별개의 전용 Supabase 프로젝트용.
-- 서비스(일자리·생활·광장)가 같이 쓰는 것만 둔다: 회원 프로필·광장 캐릭터·대화·친구·차단·신고·등록물·관심·알림.

-- ───────── 회원 프로필 (로그인은 Supabase Auth: Google·이메일) ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 40),
  country text not null default 'KR' check (char_length(country) between 2 and 3),
  language text not null default 'ko' check (char_length(language) between 2 and 5),
  bio text not null default '' check (char_length(bio) <= 500),
  seeker jsonb,
  business jsonb,
  role text not null default 'user' check (role in ('user', 'admin')),
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, left(btrim(coalesce(nullif(new.raw_user_meta_data ->> 'nickname', ''), nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'user')), 40));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ───────── 차단(다른 규칙들이 읽는다) ─────────
create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
create function public.is_blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x))
$$;

-- ───────── 광장 캐릭터(가입 정보와 별도) ─────────
create table public.characters (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  age int not null check (age between 1 and 120),
  gender text not null check (gender in ('male', 'female', 'other')),
  city text not null default '' check (char_length(city) <= 60),
  updated_at timestamptz not null default now()
);

-- ───────── 대화(개인·그룹·채용·거래 공통) ─────────
create table public.threads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'group', 'job', 'trade')),
  title text not null default '' check (char_length(title) <= 80),
  ref text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.thread_members (
  thread_id uuid not null references public.threads(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (thread_id, member_id)
);
create index thread_members_member_idx on public.thread_members (member_id);
create table public.messages (
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.threads(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  lang text not null default 'ko',
  created_at timestamptz not null default now()
);
create index messages_thread_idx on public.messages (thread_id, id);

create function public.is_member(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.thread_members where thread_id = t and member_id = auth.uid())
$$;
create function public.can_send(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_member(t) and (
    (select kind from public.threads where id = t) = 'group'
    or not exists (select 1 from public.thread_members tm where tm.thread_id = t and tm.member_id <> auth.uid() and public.is_blocked(auth.uid(), tm.member_id))
  )
$$;

-- 두 사람 대화 열기(이미 있으면 그대로). 차단 관계면 거절.
create function public.open_direct(other uuid, p_kind text default 'dm', p_ref text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if other is null or other = me then raise exception 'self' using errcode = '22023'; end if;
  if p_kind not in ('dm', 'job', 'trade') then raise exception 'bad_kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = other) then raise exception 'not_found' using errcode = '22023'; end if;
  if public.is_blocked(me, other) then raise exception 'blocked' using errcode = '42501'; end if;
  select t.id into tid from public.threads t
   where t.kind = p_kind and t.ref is not distinct from p_ref
     and exists (select 1 from public.thread_members a where a.thread_id = t.id and a.member_id = me)
     and exists (select 1 from public.thread_members b where b.thread_id = t.id and b.member_id = other)
     and (select count(*) from public.thread_members c where c.thread_id = t.id) = 2
   limit 1;
  if tid is null then
    insert into public.threads (kind, ref, created_by) values (p_kind, p_ref, me) returning id into tid;
    insert into public.thread_members (thread_id, member_id) values (tid, me), (tid, other);
  end if;
  return tid;
end $$;

create function public.create_room(p_title text) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'empty' using errcode = '22023'; end if;
  insert into public.threads (kind, title, created_by) values ('group', btrim(p_title), me) returning id into tid;
  insert into public.thread_members (thread_id, member_id) values (tid, me);
  return tid;
end $$;

-- ───────── 친구 ─────────
create table public.friends (
  a_id uuid not null default auth.uid() references public.profiles(id) on delete cascade, -- 요청한 쪽
  b_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id <> b_id)
);
create unique index friends_pair_idx on public.friends (least(a_id, b_id), greatest(a_id, b_id));

-- ───────── 신고 ─────────
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  target_kind text not null check (target_kind in ('member', 'message', 'listing')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

-- ───────── 등록물(일자리·방·중고·상점 공통) ─────────
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('job', 'room', 'used', 'shop')),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  price text not null default '' check (char_length(price) <= 60),
  city text not null default '' check (char_length(city) <= 60),
  image_url text check (image_url is null or char_length(image_url) <= 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index listings_kind_idx on public.listings (kind, created_at desc);

-- ───────── 관심·알림 ─────────
create table public.favorites (
  member_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  ref text not null check (ref ~ '^[a-z]+:[0-9a-f-]{8,64}$'),
  created_at timestamptz not null default now(),
  primary key (member_id, ref)
);
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  text text not null,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notices_member_idx on public.notices (member_id, created_at desc);

-- ───────── 자동 처리(트리거) ─────────
create function public.on_message_created() returns trigger language plpgsql security definer set search_path = public as $$
declare nick text;
begin
  select nickname into nick from public.profiles where id = new.sender_id;
  insert into public.notices (member_id, text, link)
  select tm.member_id, left(coalesce(nick, '') || ': ' || new.body, 80), '/chat/' || new.thread_id
    from public.thread_members tm where tm.thread_id = new.thread_id and tm.member_id <> new.sender_id;
  update public.thread_members set last_read_at = new.created_at where thread_id = new.thread_id and member_id = new.sender_id;
  return new;
end $$;
create trigger messages_notify after insert on public.messages for each row execute function public.on_message_created();

create function public.on_friend_requested() returns trigger language plpgsql security definer set search_path = public as $$
declare nick text;
begin
  select nickname into nick from public.profiles where id = new.a_id;
  insert into public.notices (member_id, text, link) values (new.b_id, coalesce(nick, '') || ' →', '/me');
  return new;
end $$;
create trigger friends_notify after insert on public.friends for each row execute function public.on_friend_requested();

create function public.on_block_created() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.friends where (a_id = new.blocker_id and b_id = new.blocked_id) or (a_id = new.blocked_id and b_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_cleanup after insert on public.blocks for each row execute function public.on_block_created();

-- ───────── 접근 규칙(RLS) ─────────
alter table public.profiles enable row level security;
alter table public.blocks enable row level security;
alter table public.characters enable row level security;
alter table public.threads enable row level security;
alter table public.thread_members enable row level security;
alter table public.messages enable row level security;
alter table public.friends enable row level security;
alter table public.reports enable row level security;
alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.notices enable row level security;

-- 기본 권한은 모두 회수한 뒤 필요한 것만 준다.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_blocked(uuid, uuid), public.is_member(uuid), public.can_send(uuid) to anon, authenticated;
grant execute on function public.open_direct(uuid, text, text), public.create_room(text) to authenticated;

grant select on public.profiles to authenticated;
grant update (nickname, country, language, bio, seeker, business, last_seen) on public.profiles to authenticated; -- role은 못 바꾼다
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, delete on public.blocks to authenticated;
create policy blocks_read_own on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy blocks_insert_own on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy blocks_delete_own on public.blocks for delete to authenticated using (blocker_id = auth.uid());

grant select, insert, update, delete on public.characters to authenticated;
create policy characters_read on public.characters for select to authenticated using (member_id = auth.uid() or not public.is_blocked(auth.uid(), member_id));
create policy characters_write_own on public.characters for insert to authenticated with check (member_id = auth.uid());
create policy characters_update_own on public.characters for update to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());
create policy characters_delete_own on public.characters for delete to authenticated using (member_id = auth.uid());

grant select on public.threads to authenticated;
create policy threads_read on public.threads for select to authenticated using (kind = 'group' or public.is_member(id));

grant select, insert, update, delete on public.thread_members to authenticated;
revoke update on public.thread_members from authenticated;
grant update (last_read_at) on public.thread_members to authenticated;
create policy tm_read on public.thread_members for select to authenticated using (member_id = auth.uid() or public.is_member(thread_id));
create policy tm_join_group on public.thread_members for insert to authenticated with check (member_id = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and t.kind = 'group'));
create policy tm_update_own on public.thread_members for update to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());
create policy tm_leave_group on public.thread_members for delete to authenticated using (member_id = auth.uid() and exists (select 1 from public.threads t where t.id = thread_id and t.kind = 'group'));

grant select, insert on public.messages to authenticated;
create policy messages_read on public.messages for select to authenticated using (public.is_member(thread_id));
create policy messages_send on public.messages for insert to authenticated with check (sender_id = auth.uid() and public.can_send(thread_id));

grant select, insert, update (status), delete on public.friends to authenticated;
create policy friends_read on public.friends for select to authenticated using (auth.uid() in (a_id, b_id));
create policy friends_request on public.friends for insert to authenticated with check (a_id = auth.uid() and status = 'pending' and not public.is_blocked(a_id, b_id));
create policy friends_accept on public.friends for update to authenticated using (b_id = auth.uid() and status = 'pending') with check (b_id = auth.uid() and status = 'accepted');
create policy friends_delete on public.friends for delete to authenticated using (auth.uid() in (a_id, b_id));

grant select, insert on public.reports to authenticated;
grant update (status) on public.reports to authenticated;
create policy reports_read on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_admin_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.listings to anon;
grant select, insert, delete on public.listings to authenticated;
grant update (title, description, price, city, image_url, hidden) on public.listings to authenticated;
create policy listings_read on public.listings for select to anon, authenticated using (
  owner_id = auth.uid() or public.is_admin() or (not hidden and not public.is_blocked(auth.uid(), owner_id)));
create policy listings_insert on public.listings for insert to authenticated with check (owner_id = auth.uid() and not hidden);
create policy listings_update on public.listings for update to authenticated using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
create policy listings_delete on public.listings for delete to authenticated using (owner_id = auth.uid());

grant select, insert, delete on public.favorites to authenticated;
create policy favorites_own on public.favorites for all to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());

grant select, delete on public.notices to authenticated;
grant update (read) on public.notices to authenticated;
create policy notices_own on public.notices for all to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());

-- 실시간 전달(Supabase에만 있는 publication)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.notices, public.thread_members, public.threads, public.friends, public.listings;
  end if;
end $$;
