-- B07 번역 저장·재사용(대표 규칙: 같은 메시지+같은 언어는 다시 번역하지 않고 저장 결과를 쓴다, 동시에 같은 번역을 두 번 부르지 않는다).
-- 표는 대화 참여자만 읽고, 쓰기는 아래 두 함수로만(직접 쓰기 권한 없음).
create table public.message_translations (
  message_id bigint not null references public.messages(id) on delete cascade,
  lang text not null check (lang in ('ko','vi','en')),
  body text check (body is null or char_length(body) between 1 and 4000),
  claimed_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (message_id, lang),
  check ((body is null) = (done_at is null))
);
alter table public.message_translations enable row level security;
revoke all on public.message_translations from anon, authenticated;
grant select on public.message_translations to authenticated;
create policy message_translations_read on public.message_translations for select to authenticated
  using (body is not null and public.is_member((select thread_id from public.messages m where m.id = message_id)));

-- 번역 시작 신청: done(저장된 번역 있음) / claimed(내가 번역 담당) / busy(다른 요청이 번역 중, 30초 안)
create function public.claim_translation(m bigint, l text) returns jsonb language plpgsql security definer set search_path = public as $$
declare t uuid; got public.message_translations; n int;
begin
  select thread_id into t from public.messages where id = m;
  if t is null or not public.is_member(t) then raise exception 'forbidden'; end if;
  if l not in ('ko','vi','en') then raise exception 'invalid_lang'; end if;
  select * into got from public.message_translations where message_id = m and lang = l;
  if found and got.body is not null then return jsonb_build_object('status','done','body',got.body); end if;
  insert into public.message_translations(message_id, lang) values (m, l)
    on conflict (message_id, lang) do update set claimed_at = now() where public.message_translations.body is null and public.message_translations.claimed_at < now() - interval '30 seconds';
  get diagnostics n = row_count;
  if n = 1 then return jsonb_build_object('status','claimed'); end if;
  select * into got from public.message_translations where message_id = m and lang = l;
  if got.body is not null then return jsonb_build_object('status','done','body',got.body); end if;
  return jsonb_build_object('status','busy');
end $$;

-- 번역 저장: 신청이 있고 아직 비어 있을 때만. 이미 저장된 번역은 바꾸지 않는다.
create function public.save_translation(m bigint, l text, b text) returns void language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select thread_id into t from public.messages where id = m;
  if t is null or not public.is_member(t) then raise exception 'forbidden'; end if;
  if b is null or char_length(btrim(b)) not between 1 and 4000 then raise exception 'invalid_body'; end if;
  update public.message_translations set body = btrim(b), done_at = now() where message_id = m and lang = l and body is null;
end $$;
revoke all on function public.claim_translation(bigint,text), public.save_translation(bigint,text,text) from public, anon;
grant execute on function public.claim_translation(bigint,text), public.save_translation(bigint,text,text) to authenticated;
