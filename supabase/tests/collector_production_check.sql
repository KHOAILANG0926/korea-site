-- 운영 확인 SQL(읽기 전용): collector 적용 뒤 실행. 표·RLS·공개 차단·작업 줄·예약·금고 열쇠가 빠지면 예외.
do $$
declare missing text[] := '{}'; t text;
begin
  foreach t in array array['collector_state', 'collector_queue', 'collector_runs'] loop
    if to_regclass('public.' || t) is null then raise exception '운영 확인 실패(정기 수집): 표 없음 %', t; end if;
    if not exists (select 1 from pg_class where oid = ('public.' || t)::regclass and relrowsecurity) then missing := missing || (t || ' RLS 꺼짐'); end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t) then missing := missing || (t || ' 공개 규칙이 있음'); end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then missing := missing || (t || ' 회원·비회원이 읽을 수 있음'); end if;
  end loop;
  if (select count(*) from public.collector_state where task in ('work24_discover', 'work24_recheck')) <> 2 then missing := missing || '작업 줄 2개가 아님'::text; end if;
  if has_function_privilege('anon', 'public.collector_call(text)', 'execute') or has_function_privilege('authenticated', 'public.collector_key_ok(text)', 'execute') then missing := missing || '회원·비회원이 수집 함수를 부를 수 있음'::text; end if;
  -- 운영(Supabase)에만 있는 것: 예약 2개·금고 열쇠. 시험 DB에는 pg_cron이 없어 이 부분은 건너뛴다.
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    if to_regclass('cron.job') is null then missing := missing || 'pg_cron 없음'::text;
    else
      execute 'select count(*) from cron.job where jobname in (''work24-discover'', ''work24-recheck'')' into t;
      if t::int <> 2 then missing := missing || '예약 2개가 아님'::text; end if;
    end if;
    if to_regclass('vault.secrets') is null or not exists (select 1 from vault.secrets where name = 'collector_cron_key') then missing := missing || '금고 열쇠 없음'::text; end if;
  end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(정기 수집): %', array_to_string(missing, ' / '); end if;
end $$;
