-- B07 번역 사용량 집계(대표 2026-12-13: 회원별 번역 횟수 제한은 두지 않고, 실제 AI 호출량·토큰·비용·번역 재사용률을 모은다).
-- 날짜(한국 시간)·모델별 한 줄. 쓰기는 번역 서버(service_role)의 함수 하나로만, 읽기는 관리자만. 메시지 내용·회원 번호는 담지 않는다.
create table public.translation_usage_daily (
  day date not null,
  model text not null check (char_length(model) between 1 and 80),
  ai_calls integer not null default 0 check (ai_calls >= 0),        -- AI 번역 성공 호출
  ai_failures integer not null default 0 check (ai_failures >= 0),  -- AI 오류·시간 초과(다시 신청 가능)
  reused integer not null default 0 check (reused >= 0),            -- 저장된 번역을 그대로 돌려준 횟수(AI 미호출)
  input_tokens bigint not null default 0 check (input_tokens >= 0),
  output_tokens bigint not null default 0 check (output_tokens >= 0),
  cost_usd numeric(14,6) not null default 0 check (cost_usd >= 0),  -- 서버 가격표로 계산한 예상 비용(미국 달러)
  ai_ms bigint not null default 0 check (ai_ms >= 0),               -- AI 응답에 걸린 시간 합(밀리초) — 평균 = ai_ms / (ai_calls + ai_failures)
  primary key (day, model)
);
alter table public.translation_usage_daily enable row level security;
revoke all on public.translation_usage_daily from anon, authenticated;
grant select on public.translation_usage_daily to authenticated;
create policy translation_usage_admin_read on public.translation_usage_daily for select to authenticated using (public.is_admin());

-- kind: ai(성공 호출) / ai_failed(실패 호출) / reused(저장본 재사용). 값은 날마다 더해진다.
create function public.record_translation_usage(mdl text, kind text, in_tok integer, out_tok integer, cost numeric, ms integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if kind not in ('ai','ai_failed','reused') then raise exception 'invalid_kind'; end if;
  if mdl is null or char_length(mdl) not between 1 and 80 then raise exception 'invalid_model'; end if;
  if coalesce(in_tok,0) < 0 or coalesce(out_tok,0) < 0 or coalesce(cost,0) < 0 or coalesce(ms,0) < 0 then raise exception 'invalid_usage'; end if;
  insert into public.translation_usage_daily as u (day, model, ai_calls, ai_failures, reused, input_tokens, output_tokens, cost_usd, ai_ms)
  values ((now() at time zone 'Asia/Seoul')::date, mdl, (kind = 'ai')::int, (kind = 'ai_failed')::int, (kind = 'reused')::int,
          coalesce(in_tok,0), coalesce(out_tok,0), coalesce(cost,0), coalesce(ms,0))
  on conflict (day, model) do update set
    ai_calls = u.ai_calls + excluded.ai_calls, ai_failures = u.ai_failures + excluded.ai_failures, reused = u.reused + excluded.reused,
    input_tokens = u.input_tokens + excluded.input_tokens, output_tokens = u.output_tokens + excluded.output_tokens,
    cost_usd = u.cost_usd + excluded.cost_usd, ai_ms = u.ai_ms + excluded.ai_ms;
end $$;
revoke all on function public.record_translation_usage(text,text,integer,integer,numeric,integer) from public, anon, authenticated;
grant execute on function public.record_translation_usage(text,text,integer,integer,numeric,integer) to service_role;
