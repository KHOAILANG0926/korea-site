-- 직원 권한(대표 지시 2026-12-15, 작업 그룹 #136): 직원(staff)은 관리자 페이지를 보고 공고를 고치거나 지울(휴지통) 수 있다.
-- 권한을 주고 뺏는 일·회원 정지·관리 기록 열람·환율·번역 사용량은 관리자(admin)만 한다(그대로).
-- '삭제'는 휴지통이다: 공고를 숨기고 누가·언제·왜 지웠는지 남긴다. 줄을 실제로 지우지 않으며 직원·관리자가 되살릴 수 있다(데이터 삭제 없음).
-- 직원·관리자가 남의 공고를 고치면 무엇을 바꿨는지 관리 기록(admin_actions)에 자동으로 남는다.
-- 변경 성격: 권한 값 1개 추가(staff), 정책 4개를 '관리자'→'관리자 또는 직원'으로 넓힘(공고 읽기·고치기, 신고 읽기·처리),
--   listings.updated_at 칸 추가(동시 수정 확인용, 기존 줄은 적용 시각으로 채움 — 다른 값은 바꾸지 않음), 관리 기록 칸·종류 추가,
--   함수 7개(is_staff·휴지통·되살리기·일괄 처리·검수 목록·대시보드 숫자·작업 이력)와 트리거 3개 추가. 데이터 삭제·실제 DELETE 권한 확대 없음.
-- 작업 이력은 트리거 한 곳이 남긴다: 화면·함수·직접 API(PostgREST) 어느 길로 고쳐도 같은 기록(작업자·시간·대상·바뀐 칸의 전후 값)이 남고, 건너뛰는 길이 없다.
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

-- ④ 관리 기록: 공고 수정·휴지통·되살리기·신고 처리 종류와 공고 칸 추가
alter table public.admin_actions drop constraint if exists admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check check (action in ('set_role', 'suspend', 'unsuspend', 'listing_edit', 'listing_trash', 'listing_restore', 'report_update'));
alter table public.admin_actions add column if not exists listing_id uuid references public.listings(id) on delete set null;
create index if not exists admin_actions_created_idx on public.admin_actions (created_at desc);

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

-- ⑥ 동시 수정 확인: 줄이 바뀔 때마다 updated_at 을 새로 찍는다(화면은 읽은 updated_at 이 그대로일 때만 저장 → 남이 먼저 고쳤으면 덮어쓰지 않고 거절).
--    수집 글의 상세 내용을 처음 고칠 때는 수집 당시 원문을 attrs.source_text 에 한 번 보관한다(원문·추출 결과·현재 값을 나눠 검수).
alter table public.listings add column if not exists updated_at timestamptz not null default now();
create or replace function public.listings_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  if coalesce(old.attrs, '{}'::jsonb) ? 'source_text' then -- 한 번 보관한 원문은 누구도 바꾸거나 지우지 못한다
    new.attrs := coalesce(new.attrs, '{}'::jsonb) || jsonb_build_object('source_text', old.attrs->'source_text');
  elsif coalesce(old.attrs, '{}'::jsonb) ? 'source' and new.description is distinct from old.description then
    new.attrs := coalesce(new.attrs, '{}'::jsonb) || jsonb_build_object('source_text', old.description);
  else
    new.attrs := case when new.attrs is null then null else new.attrs - 'source_text' end; -- 원문 보관 칸은 이 트리거만 쓴다
  end if;
  return new;
end $$;
drop trigger if exists trg_listings_touch on public.listings;
create trigger trg_listings_touch before update on public.listings for each row execute function public.listings_touch();

-- ⑦ 작업 이력(한 곳): 직원·관리자가 남의 공고를 고치면 바뀐 칸의 전후 값을 남긴다. 휴지통 표시가 생기면 listing_trash, 없어지면 listing_restore,
--    그 밖은 listing_edit. 작성자 본인 수정·수집기(로그인 없음)는 기록하지 않는다. 건너뛰는 조건은 이것뿐이다.
create or replace function public.listings_staff_log() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); c text; k text; b jsonb := '{}'; a jsonb := '{}'; act text := 'listing_edit';
begin
  if auth.uid() is null or auth.uid() = old.owner_id or not public.is_staff() then return null; end if;
  foreach c in array array['title','description','price','city','country','address','lat','lng','image_url','hidden','expires_at','always_open'] loop
    if o->c is distinct from n->c then b := b || jsonb_build_object(c, o->c); a := a || jsonb_build_object(c, n->c); end if;
  end loop;
  for k in select jsonb_object_keys(coalesce(o->'attrs', '{}'::jsonb) || coalesce(n->'attrs', '{}'::jsonb)) loop
    if k = 'source_text' then continue; end if; -- 원문 보관 칸은 트리거만 쓰고(위 description 전후 값과 같은 내용) 바뀌지 않는다
    if (o->'attrs'->k) is distinct from (n->'attrs'->k) then b := b || jsonb_build_object('attrs.' || k, o->'attrs'->k); a := a || jsonb_build_object('attrs.' || k, n->'attrs'->k); end if;
  end loop;
  if a = '{}'::jsonb then return null; end if;
  if (o->'attrs'->'trashed') is null and (n->'attrs'->'trashed') is not null then act := 'listing_trash';
  elsif (o->'attrs'->'trashed') is not null and (n->'attrs'->'trashed') is null then act := 'listing_restore'; end if;
  insert into public.admin_actions(admin_id, action, listing_id, detail) values (auth.uid(), act, new.id, jsonb_build_object('before', b, 'after', a));
  return null;
end $$;
drop trigger if exists trg_listings_staff_log on public.listings;
create trigger trg_listings_staff_log after update on public.listings for each row execute function public.listings_staff_log();

-- 신고 처리 기록(직원·관리자)
create or replace function public.reports_staff_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_staff() or to_jsonb(old) = to_jsonb(new) then return null; end if;
  insert into public.admin_actions(admin_id, action, detail) values (auth.uid(), 'report_update', jsonb_build_object('report_id', new.id, 'before', jsonb_build_object('status', old.status), 'after', jsonb_build_object('status', new.status)));
  return null;
end $$;
drop trigger if exists trg_reports_staff_log on public.reports;
create trigger trg_reports_staff_log after update on public.reports for each row execute function public.reports_staff_log();

-- ⑧ 휴지통·되살리기·일괄 처리(직원 이상). 휴지통 = 숨김 + attrs.trashed(누가·언제·왜·휴지통 전 숨김 여부), 줄은 지우지 않는다.
--    기록은 위 트리거가 남긴다(함수가 따로 쓰지 않음). 한 번에 200건까지, 대상 상태가 아닌 줄은 건너뛴다(남이 먼저 바꾼 상태를 덮지 않음).
create or replace function public.staff_bulk_listings(p_ids uuid[], p_action text, p_reason text default '') returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_action not in ('publish', 'hide', 'trash', 'restore') then raise exception 'invalid_action' using errcode = '22023'; end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 or array_length(p_ids, 1) > 200 then raise exception 'invalid_ids' using errcode = '22023'; end if;
  if p_action = 'publish' then update public.listings set hidden = false where id = any(p_ids) and hidden and not attrs ? 'trashed';
  elsif p_action = 'hide' then update public.listings set hidden = true where id = any(p_ids) and not hidden and not attrs ? 'trashed';
  elsif p_action = 'trash' then update public.listings set hidden = true,
      attrs = coalesce(attrs, '{}'::jsonb) || jsonb_build_object('trashed', jsonb_build_object('by', auth.uid(), 'at', now(), 'reason', left(coalesce(p_reason, ''), 200), 'was_hidden', hidden))
    where id = any(p_ids) and not coalesce(attrs, '{}'::jsonb) ? 'trashed';
  else update public.listings set hidden = coalesce((attrs->'trashed'->>'was_hidden')::boolean, false), attrs = attrs - 'trashed' where id = any(p_ids) and attrs ? 'trashed';
  end if;
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.staff_trash_listing(p_listing uuid, p_reason text default '') returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.listings where id = p_listing) then raise exception 'not_found' using errcode = '22023'; end if;
  perform public.staff_bulk_listings(array[p_listing], 'trash', p_reason);
end $$;
create or replace function public.staff_restore_listing(p_listing uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.listings where id = p_listing and attrs ? 'trashed') then raise exception 'not_trashed' using errcode = '22023'; end if;
  perform public.staff_bulk_listings(array[p_listing], 'restore', '');
end $$;

-- ⑨ 검수 목록(서버 쪽 거르기·쪽 나누기, 상한 없이 전체 DB 기준): 상태·숨김 이유·수집원·검색. total 은 거른 전체 건수.
--    숨김 이유 'manual' = 수집 이유 없이 숨긴 글. 호출한 사람의 읽기 권한(RLS)을 그대로 쓴다(security invoker).
create or replace function public.admin_listings(p_status text default '', p_reason text default '', p_source text default '', p_q text default '', p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable set search_path = public as $$
declare r jsonb; q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  with f as (
    select l.* from public.listings l
    where (coalesce(p_status, '') = '' or (p_status = 'public' and not l.hidden) or (p_status = 'hidden' and l.hidden and not coalesce(l.attrs, '{}'::jsonb) ? 'trashed') or (p_status = 'trash' and coalesce(l.attrs, '{}'::jsonb) ? 'trashed'))
      and (coalesce(p_reason, '') = '' or (l.hidden and not coalesce(l.attrs, '{}'::jsonb) ? 'trashed' and (
        (p_reason = 'manual' and coalesce(jsonb_array_length(case when jsonb_typeof(l.attrs->'review') = 'array' then l.attrs->'review' end), 0) = 0)
        or (p_reason <> 'manual' and l.attrs->'review' @> jsonb_build_array(p_reason)))))
      and (coalesce(p_source, '') = '' or l.attrs->>'source' = p_source)
      and (q is null or l.title ilike '%' || q || '%' or l.address ilike '%' || q || '%' or l.city ilike '%' || q || '%' or coalesce(l.attrs->>'company', '') ilike '%' || q || '%')
  )
  select jsonb_build_object('total', (select count(*) from f), 'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id) from (select * from f order by created_at desc, id limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb)) into r;
  return r;
end $$;

-- ⑩ 대시보드 숫자(전체 DB 기준): 상태별·오늘 새 글·숨김 이유별·수집원/수집일별(최근 7묶음)·열린 신고
create or replace function public.admin_listing_stats() returns jsonb language plpgsql stable set search_path = public as $$
declare r jsonb;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  with l as (select hidden, attrs, created_at, coalesce(attrs, '{}'::jsonb) ? 'trashed' as trashed, case when jsonb_typeof(attrs->'review') = 'array' then attrs->'review' else '[]'::jsonb end as review from public.listings)
  select jsonb_build_object(
    'public', (select count(*) from l where not hidden),
    'hidden', (select count(*) from l where hidden and not trashed),
    'trash', (select count(*) from l where trashed),
    'today', (select count(*) from l where created_at >= date_trunc('day', now())),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'reasons', coalesce((select jsonb_object_agg(reason, n) from (
        select reason, count(*) as n from (select jsonb_array_elements_text(case when jsonb_array_length(review) = 0 then '["manual"]'::jsonb else review end) as reason from l where hidden and not trashed) z group by reason) y), '{}'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'day', dt, 'n', n, 'hidden', h) order by dt desc, source) from (
        select attrs->>'source' as source, left(attrs->>'collected_at', 10) as dt, count(*) as n, count(*) filter (where hidden) as h
        from l where attrs ? 'source' and attrs ? 'collected_at' group by 1, 2 order by 2 desc limit 7) s), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- ⑪ 작업 이력 보기(관리자만): 작업자 이름·시간·대상(공고 제목·회원 이름)·전후 값
create or replace function public.admin_action_log(p_limit integer default 50, p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('total', (select count(*) from public.admin_actions), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'at', a.created_at, 'action', a.action, 'actor', p.nickname, 'actor_id', a.admin_id, 'listing_id', a.listing_id, 'listing_title', l.title, 'target', t.nickname, 'detail', a.detail) order by a.created_at desc, a.id)
    from (select * from public.admin_actions order by created_at desc, id limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) a
    left join public.profiles p on p.id = a.admin_id left join public.profiles t on t.id = a.target_id left join public.listings l on l.id = a.listing_id), '[]'::jsonb));
end $$;

revoke execute on function public.staff_trash_listing(uuid, text), public.staff_restore_listing(uuid), public.staff_bulk_listings(uuid[], text, text),
  public.admin_listings(text, text, text, text, integer, integer), public.admin_listing_stats(), public.admin_action_log(integer, integer) from public, anon;
grant execute on function public.staff_trash_listing(uuid, text), public.staff_restore_listing(uuid), public.staff_bulk_listings(uuid[], text, text),
  public.admin_listings(text, text, text, text, integer, integer), public.admin_listing_stats(), public.admin_action_log(integer, integer) to authenticated;
