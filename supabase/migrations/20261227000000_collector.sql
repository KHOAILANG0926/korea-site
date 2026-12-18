-- 고용24 정기 수집을 GitHub Actions에서 Supabase로(대표 2026-12-18 「운영 작업은 기존 서비스 제공량 안으로」). 실행 = Edge Function work24-tick(supabase/functions).
-- 표 3개는 서버 전용(RLS 켜고 공개 규칙 없음 — 회원·비회원은 읽지도 쓰지도 못함). 지우는 경로 없음(대기열도 상태만 바꾼다).
--   collector_state: 작업별 설정·차례(겹쳐 돌지 않게)·하루 상한·마지막 결과. enabled=false면 예약이 함수를 부르지 않는다(끄기 = 이 칸 하나).
--   collector_queue: 상세를 읽을 고용24 번호(pending → sent·gone·failed).
--   collector_runs: 실행 기록(시작·끝·결과) — 비용·장애 확인용.
-- 예약(pg_cron) + 호출(pg_net): 신규 10분마다, 다시 확인 매시 7분. 부르는 열쇠는 DB 안에서 만들어 금고(vault)에만 둔다 — 파일·로그·GitHub에 나오지 않는다.
create table if not exists public.collector_state (
  task text primary key check (task in ('work24_discover', 'work24_recheck')),
  enabled boolean not null default true,
  busy_until timestamptz,
  day_kst text check (day_kst ~ '^\d{8}$'),
  day_count int not null default 0 check (day_count >= 0),
  daily_cap int not null default 150 check (daily_cap between 0 and 3000),   -- 신규 하루 상한: 위치 검색(Google) 무료 범위 안(월 5,000건 — docs/ops/work24-collection-plan.md)
  per_run int not null default 40 check (per_run between 1 and 200),         -- 한 번 실행에 상세를 읽는 수(1.5초 간격 → 약 60초)
  list_pages int not null default 3 check (list_pages between 1 and 20),
  retry_max int not null default 50 check (retry_max between 0 and 500),
  last_run_at timestamptz,
  last_result jsonb
);
insert into public.collector_state (task) values ('work24_discover'), ('work24_recheck') on conflict (task) do nothing;

create table if not exists public.collector_queue (
  source text not null check (source = 'work24'),
  source_id text not null check (source_id ~ '^K[A-Z0-9]{10,20}$'),
  status text not null default 'pending' check (status in ('pending', 'sent', 'gone', 'failed')),
  tries int not null default 0 check (tries >= 0),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (source, source_id)
);
create index if not exists collector_queue_pending_idx on public.collector_queue (added_at, source_id) where status = 'pending';

create table if not exists public.collector_runs (
  id bigint generated always as identity primary key,
  task text not null,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  result jsonb not null
);
create index if not exists collector_runs_task_idx on public.collector_runs (task, finished_at desc);

alter table public.collector_state enable row level security;
alter table public.collector_queue enable row level security;
alter table public.collector_runs enable row level security;
revoke all on public.collector_state, public.collector_queue, public.collector_runs from public, anon, authenticated;
grant select, update on public.collector_state to service_role;
grant select, insert, update on public.collector_queue to service_role;
grant select, insert on public.collector_runs to service_role;

-- 차례 잡기: 켜져 있고 아무도 실행 중이 아닐 때만 잡는다(한 줄 갱신이라 동시에 둘이 잡을 수 없음).
create or replace function public.collector_claim(p_task text, p_secs int)
returns setof public.collector_state language sql security invoker set search_path = public as $$
  update public.collector_state set busy_until = now() + make_interval(secs => greatest(60, least(p_secs, 900)))
  where task = p_task and enabled and (busy_until is null or busy_until < now())
  returning *
$$;

create or replace function public.collector_finish(p_task text, p_started timestamptz, p_result jsonb, p_day_kst text, p_day_count int)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.collector_state set busy_until = null, last_run_at = now(), last_result = p_result,
    day_kst = coalesce(p_day_kst, day_kst), day_count = coalesce(p_day_count, day_count)
  where task = p_task;
  insert into public.collector_runs (task, started_at, result) values (p_task, p_started, coalesce(p_result, '{}'::jsonb));
end $$;

-- 실패 횟수: p_max번 실패한 번호는 failed로 남기고 다시 고르지 않는다(지우지 않음).
create or replace function public.collector_fail(p_ids text[], p_max int)
returns void language sql security invoker set search_path = public as $$
  update public.collector_queue set tries = tries + 1, updated_at = now(),
    status = case when tries + 1 >= p_max then 'failed' else status end
  where source = 'work24' and source_id = any(p_ids) and status = 'pending'
$$;

-- 함수가 받은 열쇠가 금고의 열쇠와 같은지만 답한다(열쇠 값은 돌려주지 않음).
create or replace function public.collector_key_ok(p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean := false;
begin
  if to_regclass('vault.decrypted_secrets') is null or coalesce(p_key, '') = '' then return false; end if;
  execute 'select exists (select 1 from vault.decrypted_secrets where name = ''collector_cron_key'' and decrypted_secret = $1)' into ok using p_key;
  return ok;
end $$;

-- 예약이 부르는 입구: 꺼져 있거나 실행 중이면 함수를 부르지 않는다(헛호출 없음). 함수 주소는 공개 주소.
create or replace function public.collector_call(p_task text)
returns void language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not exists (select 1 from public.collector_state where task = p_task and enabled and (busy_until is null or busy_until < now())) then return; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''collector_cron_key'' limit 1' into k;
  if k is null then raise warning 'collector_call: 금고 열쇠 없음'; return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
    using 'https://wuorkrreiryqrfhajgwz.supabase.co/functions/v1/work24-tick', jsonb_build_object('task', p_task),
          jsonb_build_object('content-type', 'application/json', 'x-collector-key', k);
end $$;

revoke all on function public.collector_claim(text, int), public.collector_finish(text, timestamptz, jsonb, text, int), public.collector_fail(text[], int),
  public.collector_key_ok(text), public.collector_call(text) from public, anon, authenticated;
grant execute on function public.collector_claim(text, int), public.collector_finish(text, timestamptz, jsonb, text, int), public.collector_fail(text[], int),
  public.collector_key_ok(text) to service_role;

-- 예약·금고 열쇠(Supabase에만 있는 확장 — 시험 DB(PGlite)에는 없어서 건너뛴다). 다시 적용해도 같은 이름 예약을 덮어쓸 뿐 늘지 않는다.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net')
     and to_regclass('vault.secrets') is not null then
    create extension if not exists pg_cron;
    create extension if not exists pg_net with schema extensions;
    if not exists (select 1 from vault.secrets where name = 'collector_cron_key') then
      perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'collector_cron_key', '고용24 정기 수집 함수 호출 열쇠(DB 안에서 만듦)');
    end if;
    perform cron.schedule('work24-discover', '*/10 * * * *', 'select public.collector_call(''work24_discover'')');
    perform cron.schedule('work24-recheck', '7 * * * *', 'select public.collector_call(''work24_recheck'')');
  end if;
end $do$;
