-- B03 일자리(대표 2026-12-13): ① 공고 자동 만료·갱신 ② 간편 지원 · 지원 현황 · 채용 관리(하나로 연결된 지원 기록).
-- 병합되면 migrations-apply 가 자동 적용하고 listing_applications_production_check.sql 을 실행한다. 시험: npm run test:db (PGlite).
-- 변경 성격: 추가(칸 2개·표 1개·함수 2개)와 읽기 정책 강화(모집 기간이 끝난 등록물은 작성자·관리자만 봄). 데이터 삭제·권한 완화 없음.
-- 모집 기간 정책(대표 2026-12-13): 기본 기간·최대 기간을 두지 않는다. 직접 등록 = 업체가 정한 모집 기간, 수집 = 원문의 마감일,
-- 상시 채용(always_open)과 마감일 미기재(둘 다 빈 값)는 구분한다 — 원문·업체가 상시라고 한 것만 상시, 아무것도 없으면 '미기재'(임의로 만들지 않음).
-- 업체가 채용을 끝내면 마감(expires_at = 그 시각). 기존 줄은 미기재 그대로.

-- ───────── ① 모집 기간(마감) ─────────
alter table public.listings add column if not exists expires_at timestamptz;
alter table public.listings add column if not exists always_open boolean not null default false;
-- 상시 채용이면 마감일이 없다(둘이 동시에 있으면 어느 쪽인지 알 수 없음).
alter table public.listings add constraint listings_period_one check (not (always_open and expires_at is not null));
create index if not exists listings_expires_idx on public.listings (expires_at);
-- 연장·마감 = 작성자가 마감 시각을 다시 정함(기존 listings_update 정책: 본인 또는 관리자). 상한 없음.
grant update (expires_at, always_open) on public.listings to authenticated;

-- 모집 기간이 끝난 등록물은 작성자·관리자만 본다(마감일이 없으면 = 상시·미기재 모두 계속 보임, 나머지 조건은 기존 정책 그대로).
drop policy if exists listings_read on public.listings;
create policy listings_read on public.listings for select to anon, authenticated using (
  owner_id = auth.uid() or public.is_admin() or (not hidden and (expires_at is null or expires_at > now()) and not public.is_blocked(auth.uid(), owner_id)));

-- ───────── ② 지원 기록(간편 지원 · 지원 현황 · 채용 관리가 같은 줄을 본다) ─────────
-- 상태: submitted(지원) → viewed(작성자가 확인) → accepted / rejected(작성자 결정), withdrawn(지원자가 취소, 다시 지원 가능).
create table public.listing_applications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'submitted' check (status in ('submitted', 'viewed', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, applicant_id),
  check (applicant_id <> owner_id)
);
create index listing_applications_owner_idx on public.listing_applications (owner_id, created_at desc);
create index listing_applications_applicant_idx on public.listing_applications (applicant_id, created_at desc);
alter table public.listing_applications enable row level security;
-- 읽기: 지원자 본인 · 등록물 작성자 · 관리자. 쓰기는 아래 함수로만(직접 쓰기 권한 없음).
revoke all on public.listing_applications from anon, authenticated;
grant select on public.listing_applications to authenticated;
create policy listing_applications_read on public.listing_applications for select to authenticated
  using (applicant_id = auth.uid() or owner_id = auth.uid() or public.is_admin());

-- 간편 지원: 로그인·정지 아님·내 글 아님·보이는(숨김 아님·만료 전·차단 아님) 등록물·직접 등록 글(수집 글은 작성자가 플랫폼 계정이라 지원 대상 아님 — 출처별 지원 방식은 B03-19).
-- 취소했던 지원은 다시 지원할 수 있고, 진행 중인 지원은 중복 지원할 수 없다. 작성자에게 알림을 남긴다.
create function public.apply_listing(l uuid, msg text default '') returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.listings; aid uuid;
begin
  if me is null then raise exception 'sign_in_required'; end if;
  if exists (select 1 from public.member_suspensions where member_id = me and until > now()) then raise exception 'suspended'; end if;
  if char_length(coalesce(msg, '')) > 1000 then raise exception 'too_long'; end if;
  select * into x from public.listings where id = l;
  if not found or x.hidden or coalesce(x.expires_at <= now(), false) or public.is_blocked(me, x.owner_id) then raise exception 'not_found'; end if;
  if x.owner_id = me then raise exception 'own_listing'; end if;
  if x.attrs ? 'source' then raise exception 'external_listing'; end if;
  insert into public.listing_applications (listing_id, applicant_id, owner_id, message) values (l, me, x.owner_id, btrim(coalesce(msg, '')))
    on conflict (listing_id, applicant_id) do update set status = 'submitted', message = excluded.message, created_at = now(), updated_at = now()
    where public.listing_applications.status = 'withdrawn'
    returning id into aid;
  if aid is null then raise exception 'already_applied'; end if;
  insert into public.notices (member_id, text, link) values (x.owner_id, left('📝 ' || x.title, 80), '/jobs/hiring');
  return aid;
end $$;

-- 상태 바꾸기: 작성자는 viewed·accepted·rejected(취소된 지원은 못 바꿈), 지원자는 withdrawn(결정 전까지만).
-- 결정(accepted·rejected)은 지원자에게 알림. viewed는 아직 확인 전(submitted)일 때만 바뀐다(되돌리지 않음).
create function public.set_application_status(a uuid, s text) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.listing_applications; title text;
begin
  if me is null then raise exception 'sign_in_required'; end if;
  select * into x from public.listing_applications where id = a for update;
  if not found or (me <> x.owner_id and me <> x.applicant_id) then raise exception 'not_found'; end if;
  if me = x.owner_id and s in ('viewed', 'accepted', 'rejected') then
    if x.status = 'withdrawn' then raise exception 'withdrawn'; end if;
    if s = 'viewed' and x.status <> 'submitted' then return; end if;
  elsif me = x.applicant_id and s = 'withdrawn' then
    if x.status not in ('submitted', 'viewed') then raise exception 'decided'; end if;
  else raise exception 'invalid_status'; end if;
  if x.status = s then return; end if;
  update public.listing_applications set status = s, updated_at = now() where id = a;
  if s in ('accepted', 'rejected') then
    select l.title into title from public.listings l where l.id = x.listing_id;
    insert into public.notices (member_id, text, link) values (x.applicant_id, left(case s when 'accepted' then '✅ ' else '❌ ' end || coalesce(title, ''), 80), '/jobs/applied');
  end if;
end $$;

revoke all on function public.apply_listing(uuid, text), public.set_application_status(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_listing(uuid, text), public.set_application_status(uuid, text) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.listing_applications;
  end if;
end $$;
