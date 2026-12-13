-- B03 일자리(대표 2026-12-13): ① 공고 번역 저장·재사용 ② 급여 환산용 환율.
-- 병합되면 migrations-apply 가 자동 적용하고 listing_translate_rates_production_check.sql 을 실행한다. 시험: npm run test:db (PGlite).
-- 변경 성격: 추가(표 2개·함수 4개). 기존 표·데이터·권한 변경 없음.

-- ① 글 번역 저장: 같은 글자(내용 해시)+같은 언어는 한 번만 번역하고 저장 결과를 다시 쓴다(공고마다·조회마다 다시 부르지 않음, 같은 글을 올린 다른 공고도 재사용).
--    메시지 번역(message_translations)과 같은 신청→저장 방식. 표는 번역 서버(service_role)만 쓰고 읽는다 — 회원·익명은 직접 읽기·쓰기 없음.
--    번역 대상 글은 서버가 DB의 등록물에서 직접 읽고 해시를 계산한다(브라우저가 보낸 글로 번역을 지어낼 수 없음).
create table public.text_translations (
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  lang text not null check (lang in ('ko', 'vi', 'en')),
  body text check (body is null or char_length(body) between 1 and 8000),
  claim_id uuid,
  claimed_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (hash, lang),
  check ((body is null) = (done_at is null))
);
alter table public.text_translations enable row level security;
revoke all on public.text_translations from anon, authenticated;

-- 신청: done(저장된 번역) / claimed(내가 번역 담당, claim_id) / busy(다른 요청이 번역 중). 신청 유효 120초(서버 AI 제한 25초보다 길게).
create function public.claim_text_translation(h text, l text) returns jsonb language plpgsql security definer set search_path = public as $$
declare got public.text_translations; n int; cid uuid := gen_random_uuid();
begin
  if h !~ '^[0-9a-f]{64}$' or l not in ('ko', 'vi', 'en') then raise exception 'invalid'; end if;
  select * into got from public.text_translations where hash = h and lang = l;
  if found and got.body is not null then return jsonb_build_object('status', 'done', 'body', got.body); end if;
  insert into public.text_translations (hash, lang, claim_id) values (h, l, cid)
    on conflict (hash, lang) do update set claimed_at = now(), claim_id = cid
    where public.text_translations.body is null and public.text_translations.claimed_at < now() - interval '120 seconds';
  get diagnostics n = row_count;
  if n = 1 then return jsonb_build_object('status', 'claimed', 'claim_id', cid); end if;
  select * into got from public.text_translations where hash = h and lang = l;
  if got.body is not null then return jsonb_build_object('status', 'done', 'body', got.body); end if;
  return jsonb_build_object('status', 'busy');
end $$;
-- 저장: 신청 번호가 현재 신청과 같고 아직 비어 있을 때만(저장된 번역은 바꾸지 않음).
create function public.save_text_translation(h text, l text, cid uuid, b text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if b is null or char_length(btrim(b)) not between 1 and 8000 then raise exception 'invalid_body'; end if;
  update public.text_translations set body = btrim(b), done_at = now() where hash = h and lang = l and body is null and claim_id = cid;
  get diagnostics n = row_count;
  return n = 1;
end $$;
-- 실패(AI 오류·시간 초과) 시 신청을 풀어 바로 다시 시도할 수 있게.
create function public.release_text_translation(h text, l text, cid uuid) returns void language sql security definer set search_path = public as $$
  delete from public.text_translations where hash = h and lang = l and body is null and claim_id = cid
$$;
revoke all on function public.claim_text_translation(text, text), public.save_text_translation(text, text, uuid, text), public.release_text_translation(text, text, uuid) from public, anon, authenticated;
grant execute on function public.claim_text_translation(text, text), public.save_text_translation(text, text, uuid, text), public.release_text_translation(text, text, uuid) to service_role;

-- ② 환율: 통화 1단위가 베트남 동(VND)으로 얼마인지. 누구나 읽고(급여 옆 환산 표시), 관리자만 함수로 정한다(출처·시각을 같이 남김).
create table public.exchange_rates (
  currency text primary key check (currency ~ '^[A-Z]{3}$' and currency <> 'VND'),
  vnd_per_unit numeric not null check (vnd_per_unit > 0 and vnd_per_unit < 1000000),
  source text not null default '' check (char_length(source) <= 80),
  updated_at timestamptz not null default now()
);
alter table public.exchange_rates enable row level security;
revoke all on public.exchange_rates from anon, authenticated;
grant select on public.exchange_rates to anon, authenticated;
create policy exchange_rates_read on public.exchange_rates for select to anon, authenticated using (true);
-- 환율은 하루 한 번 서버(api/rates-refresh.js, Vercel 예약 실행)가 무료 공개 환율(ExchangeRate-API 공개 주소)에서 받아 저장한다(대표 2026-12-13 "무료 자동 갱신").
-- 쓰기는 서버 열쇠(service_role)만 — 회원·관리자 화면에서 직접 넣는 경로는 없다.
create function public.save_exchange_rates(r jsonb, src text) returns integer language plpgsql security definer set search_path = public as $$
declare k text; v numeric; n integer := 0;
begin
  if jsonb_typeof(r) <> 'object' then raise exception 'bad_rates'; end if;
  for k, v in select key, (value #>> '{}')::numeric from jsonb_each(r) loop
    if k !~ '^[A-Z]{3}$' or k = 'VND' or v is null or v <= 0 or v >= 1000000 then raise exception 'bad_rate %', k; end if;
    insert into public.exchange_rates (currency, vnd_per_unit, source, updated_at) values (k, v, left(coalesce(src, ''), 80), now())
      on conflict (currency) do update set vnd_per_unit = excluded.vnd_per_unit, source = excluded.source, updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.save_exchange_rates(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_exchange_rates(jsonb, text) to service_role;

-- ── AI 번역 월 예산(대표 2026-12-13: Claude 구독 무료 API 크레딧 월 $100, 넘는 추가 과금 방지) ──
-- 공고 번역·메신저 번역이 같은 장부를 쓴다(기능별 줄, 합계로 한도 판정). 한도는 이 표 한 곳(바꾸려면 migration).
-- AI를 부르기 전에 최대 비용을 먼저 잡고(reserve) — 합계가 한도를 넘으면 거절 — 끝나면 실제 사용량으로 맞춘다(settle). 동시에 불러도 한도를 넘지 않는다.
create table public.ai_budget_settings (
  id boolean primary key default true check (id),
  monthly_cap_micro_usd bigint not null check (monthly_cap_micro_usd >= 0)
);
insert into public.ai_budget_settings (monthly_cap_micro_usd) values (100000000); -- $100 = 100,000,000 micro-USD
create table public.ai_budget_usage (
  month date not null check (month = date_trunc('month', month)::date),
  feature text not null check (feature ~ '^[a-z_]{1,30}$'),
  spent_micro_usd bigint not null default 0 check (spent_micro_usd >= 0),
  calls integer not null default 0,
  primary key (month, feature)
);
alter table public.ai_budget_settings enable row level security;
alter table public.ai_budget_usage enable row level security;
revoke all on public.ai_budget_settings, public.ai_budget_usage from anon, authenticated;
create function public.ai_budget_reserve(f text, micro bigint) returns boolean language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone 'utc')::date; cap bigint; used bigint;
begin
  if micro is null or micro <= 0 then raise exception 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtext('ai_budget'));
  select monthly_cap_micro_usd into cap from public.ai_budget_settings;
  select coalesce(sum(spent_micro_usd), 0) into used from public.ai_budget_usage where month = m;
  if cap is null or used + micro > cap then return false; end if;
  insert into public.ai_budget_usage (month, feature, spent_micro_usd, calls) values (m, f, micro, 1)
    on conflict (month, feature) do update set spent_micro_usd = public.ai_budget_usage.spent_micro_usd + micro, calls = public.ai_budget_usage.calls + 1;
  return true;
end $$;
-- 실제 사용량이 잡아 둔 금액보다 적으면 차액을 돌려준다(늘리지는 않는다 — 잡아 둔 금액이 최대치).
create function public.ai_budget_settle(f text, reserved bigint, actual bigint) returns void language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone 'utc')::date; back bigint := greatest(0, reserved - greatest(0, coalesce(actual, reserved)));
begin
  if back > 0 then
    update public.ai_budget_usage set spent_micro_usd = greatest(0, spent_micro_usd - back) where month = m and feature = f;
  end if;
end $$;
revoke all on function public.ai_budget_reserve(text, bigint), public.ai_budget_settle(text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.ai_budget_reserve(text, bigint), public.ai_budget_settle(text, bigint, bigint) to service_role;

-- ── 번역 요청 대량 차단(비회원 허용에 맞춤) — 요청자 열쇠(회원 번호 또는 IP의 해시, 원래 IP는 저장 안 함)별 분·하루 횟수 ──
create table public.translate_request_counts (
  k text not null check (k ~ '^[a-z]:[0-9a-f-]{8,64}$'),
  day date not null,
  day_count integer not null default 0,
  minute timestamptz not null,
  minute_count integer not null default 0,
  primary key (k, day)
);
alter table public.translate_request_counts enable row level security;
revoke all on public.translate_request_counts from anon, authenticated;
create function public.translate_request_hit(rk text, per_minute integer, per_day integer) returns boolean language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'utc')::date; mi timestamptz := date_trunc('minute', now()); r public.translate_request_counts;
begin
  insert into public.translate_request_counts as c (k, day, day_count, minute, minute_count) values (rk, d, 1, mi, 1)
    on conflict (k, day) do update set day_count = c.day_count + 1,
      minute_count = case when c.minute = mi then c.minute_count + 1 else 1 end, minute = mi
    returning * into r;
  return r.day_count <= per_day and r.minute_count <= per_minute;
end $$;
revoke all on function public.translate_request_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.translate_request_hit(text, integer, integer) to service_role;
