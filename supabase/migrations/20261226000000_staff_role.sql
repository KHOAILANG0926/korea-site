-- 직원 권한(대표 지시 2026-12-15, 작업 그룹 #136): 직원(staff)은 관리자 페이지를 보고 공고를 고치거나 지울(휴지통) 수 있다.
-- 권한을 주고 뺏는 일·회원 정지·관리 기록 열람·환율·번역 사용량은 관리자(admin)만 한다(그대로).
-- '삭제'는 휴지통이다: 공고를 숨기고 누가·언제·왜 지웠는지 남긴다. 줄을 실제로 지우지 않으며 직원·관리자가 되살릴 수 있다(데이터 삭제 없음).
-- 직원·관리자가 남의 공고를 고치면 무엇을 바꿨는지 관리 기록(admin_actions)에 자동으로 남는다.
-- 변경 성격: 권한 값 1개 추가(staff), 함수 3개 추가, 정책 4개를 '관리자'→'관리자 또는 직원'으로 넓힘(공고 읽기·고치기, 신고 읽기·처리), 기록 종류 추가.
-- 병합되면 migrations-apply 가 자동 적용하고 staff_role_production_check.sql 을 실행한다. 시험: npm run test:db (PGlite).

-- ① 권한 값: user / staff / admin
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'staff', 'admin'));

-- ② 직원 이상인지(관리자 포함). 호출한 본인만 판정한다.
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('staff', 'admin'))
$$;
revoke execute on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- ③ 공고 읽기·고치기, 신고 읽기·처리: 관리자 → 관리자 또는 직원 (그 밖의 조건은 기존 정책 그대로)
drop policy if exists listings_read on public.listings;
create policy listings_read on public.listings for select to anon, authenticated using (
  owner_id = auth.uid() or public.is_staff() or (not hidden and (expires_at is null or expires_at > now()) and not public.is_blocked(auth.uid(), owner_id)));
drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings for update to authenticated using (owner_id = auth.uid() or public.is_staff()) with check (owner_id = auth.uid() or public.is_staff());
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated using (reporter_id = auth.uid() or public.is_staff());
drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update on public.reports for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- ④ 관리 기록 종류 추가: 공고 수정·휴지통·되살리기
alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check check (action in ('set_role', 'suspend', 'unsuspend', 'listing_edit', 'listing_trash', 'listing_restore'));
alter table public.admin_actions add column if not exists listing_id uuid references public.listings(id) on delete set null;

-- ⑤ 권한 변경: 관리자만(그대로), 줄 수 있는 값에 staff 추가
create or replace function public.admin_set_role(target uuid, new_role text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if new_role not in ('user', 'staff', 'admin') then raise exception 'invalid_role' using errcode = '22023'; end if;
  if target = auth.uid() then raise exception 'self' using errcode = '22023'; end if;
  update public.profiles set role = new_role where id = target;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  insert into public.admin_actions(admin_id, action, target_id, detail) values (auth.uid(), 'set_role', target, jsonb_build_object('role', new_role));
end $$;

-- ⑥ 휴지통·되살리기(직원 이상). 숨김 + attrs.trashed(누가·언제·왜). 되살리면 attrs.trashed를 지우고 숨김 전 상태로 돌린다.
create or replace function public.staff_trash_listing(p_listing uuid, p_reason text default '') returns void language plpgsql security definer set search_path = public as $$
declare was boolean;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select hidden into was from public.listings where id = p_listing for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  update public.listings set hidden = true,
    attrs = coalesce(attrs, '{}'::jsonb) || jsonb_build_object('trashed', jsonb_build_object('by', auth.uid(), 'at', now(), 'reason', left(coalesce(p_reason, ''), 200), 'was_hidden', was))
  where id = p_listing;
  insert into public.admin_actions(admin_id, action, listing_id, detail) values (auth.uid(), 'listing_trash', p_listing, jsonb_build_object('reason', left(coalesce(p_reason, ''), 200)));
end $$;
create or replace function public.staff_restore_listing(p_listing uuid) returns void language plpgsql security definer set search_path = public as $$
declare t jsonb;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select attrs->'trashed' into t from public.listings where id = p_listing for update;
  if not found then raise exception 'not_found' using errcode = '22023'; end if;
  if t is null then raise exception 'not_trashed' using errcode = '22023'; end if;
  update public.listings set hidden = coalesce((t->>'was_hidden')::boolean, false), attrs = attrs - 'trashed' where id = p_listing;
  insert into public.admin_actions(admin_id, action, listing_id) values (auth.uid(), 'listing_restore', p_listing);
end $$;
revoke execute on function public.staff_trash_listing(uuid, text), public.staff_restore_listing(uuid) from public, anon;
grant execute on function public.staff_trash_listing(uuid, text), public.staff_restore_listing(uuid) to authenticated;

-- ⑦ 직원·관리자가 남의 공고를 고치면 바뀐 칸을 자동 기록(작성자 본인 수정·수집기(로그인 없음)는 기록하지 않음).
--    휴지통·되살리기는 위 함수가 따로 기록하므로 여기서는 attrs.trashed 만 바뀐 경우를 건너뛴다.
create or replace function public.listings_staff_log() returns trigger language plpgsql security definer set search_path = public as $$
declare changed text[] := '{}'; c text; o jsonb := to_jsonb(old); n jsonb := to_jsonb(new);
begin
  if auth.uid() is null or auth.uid() = old.owner_id or not public.is_staff() then return new; end if;
  foreach c in array array['title','description','price','city','country','address','lat','lng','image_url','hidden','expires_at','always_open'] loop
    if o->c is distinct from n->c then changed := changed || c; end if;
  end loop;
  if (o->'attrs') - 'trashed' is distinct from (n->'attrs') - 'trashed' then changed := changed || 'attrs'::text; end if;
  if (o->'attrs'->'trashed') is distinct from (n->'attrs'->'trashed') then return new; end if; -- 휴지통 함수가 기록함
  if array_length(changed, 1) > 0 then
    insert into public.admin_actions(admin_id, action, listing_id, detail) values (auth.uid(), 'listing_edit', new.id, jsonb_build_object('fields', to_jsonb(changed)));
  end if;
  return new;
end $$;
drop trigger if exists trg_listings_staff_log on public.listings;
create trigger trg_listings_staff_log after update on public.listings for each row execute function public.listings_staff_log();
