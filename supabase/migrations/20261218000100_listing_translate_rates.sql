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
create function public.admin_set_rate(cur text, vnd numeric, src text default '') returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.exchange_rates (currency, vnd_per_unit, source, updated_at) values (upper(cur), vnd, left(coalesce(src, ''), 80), now())
    on conflict (currency) do update set vnd_per_unit = excluded.vnd_per_unit, source = excluded.source, updated_at = now();
end $$;
revoke all on function public.admin_set_rate(text, numeric, text) from public, anon, authenticated;
grant execute on function public.admin_set_rate(text, numeric, text) to authenticated;
