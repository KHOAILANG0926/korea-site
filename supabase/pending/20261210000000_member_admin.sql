-- [초안 · 아직 적용하지 않음] 회원 권한 변경·정지·관리자 작업 기록.
-- 적용 절차: ① 이 파일을 supabase/migrations/ 로 옮긴다 ② member_admin_production_check.sql 을 supabase/tests/ 로 옮긴다
--  ③ PR 승인·병합 → migrations-apply 가 자동 적용 + 운영 확인 SQL 실행. 시험: node supabase/pending/member_admin.pending.test.mjs
-- 변경 성격: 추가(새 표 2개·함수 4개)와 쓰기 정책 강화(정지 회원은 글·대화·친구 요청 불가). 데이터 삭제·권한 완화 없음.

-- 정지 기록: 본인과 관리자만 읽는다(다른 회원에게 정지 사유가 보이지 않게 profiles와 분리).
create table public.member_suspensions (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  until timestamptz not null,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now()
);
alter table public.member_suspensions enable row level security;
grant select on public.member_suspensions to authenticated;
create policy suspensions_read on public.member_suspensions for select to authenticated using (member_id = auth.uid() or public.is_admin());

-- 관리자 작업 기록(누가 무엇을 했는지). 관리자만 읽고, 쓰기는 아래 함수만 한다.
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('set_role', 'suspend', 'unsuspend')),
  target_id uuid references public.profiles(id) on delete set null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.admin_actions enable row level security;
grant select on public.admin_actions to authenticated;
create policy admin_actions_read on public.admin_actions for select to authenticated using (public.is_admin());

create function public.is_suspended(uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.member_suspensions where member_id = uid and until > now())
$$;

-- 권한 변경: 관리자만, 자기 자신은 못 바꿈(마지막 관리자가 사라지는 사고 방지).
create function public.admin_set_role(target uuid, new_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if new_role not in ('user', 'admin') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if target = auth.uid() then raise exception 'self' using errcode = '22023'; end if;
  update public.profiles set role = new_role where id = target;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  insert into public.admin_actions(admin_id, action, target_id, detail) values (auth.uid(), 'set_role', target, jsonb_build_object('role', new_role));
end $$;

-- 정지: until 이 미래면 그 시각까지 정지, null 이면 해제. 관리자는 정지할 수 없다.
create function public.admin_suspend(target uuid, p_until timestamptz, p_reason text default '') returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = target) then raise exception 'not_found' using errcode = '22023'; end if;
  if (select role from public.profiles where id = target) = 'admin' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_until is null then
    delete from public.member_suspensions where member_id = target;
    insert into public.admin_actions(admin_id, action, target_id) values (auth.uid(), 'unsuspend', target);
  else
    if p_until <= now() then raise exception 'invalid_until' using errcode = '22023'; end if;
    insert into public.member_suspensions(member_id, until, reason) values (target, p_until, left(coalesce(p_reason, ''), 200))
      on conflict (member_id) do update set until = excluded.until, reason = excluded.reason, created_at = now();
    insert into public.admin_actions(admin_id, action, target_id, detail) values (auth.uid(), 'suspend', target, jsonb_build_object('until', p_until, 'reason', left(coalesce(p_reason, ''), 200)));
  end if;
end $$;

revoke all on function public.is_suspended(uuid), public.admin_set_role(uuid, text), public.admin_suspend(uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.is_suspended(uuid) to anon, authenticated;
grant execute on function public.admin_set_role(uuid, text), public.admin_suspend(uuid, timestamptz, text) to authenticated;

-- 정지 회원은 새 글·대화·친구 요청을 못 한다(읽기와 자기 정보 수정은 가능).
create or replace function public.can_send(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_member(t) and not public.is_suspended() and (
    (select kind from public.threads where id = t) = 'group'
    or not exists (select 1 from public.thread_members tm where tm.thread_id = t and tm.member_id <> auth.uid() and public.is_blocked(auth.uid(), tm.member_id))
  )
$$;
drop policy listings_insert on public.listings;
create policy listings_insert on public.listings for insert to authenticated with check (owner_id = auth.uid() and not hidden and not public.is_suspended());
drop policy friends_request on public.friends;
create policy friends_request on public.friends for insert to authenticated with check (a_id = auth.uid() and status = 'pending' and not public.is_blocked(a_id, b_id) and not public.is_suspended());
