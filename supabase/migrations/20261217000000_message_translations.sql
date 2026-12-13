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

-- 아래 두 함수는 번역 서버(service_role)만 실행한다. 회원이 직접 불러 번역문을 지어내거나 신청을 가로채지 못한다.
-- 서버는 로그인 회원 확인 뒤 그 회원 번호(uid)를 넘기고, 함수는 uid가 그 대화 참여자인지 다시 확인한다.
alter table public.message_translations add column claim_id uuid;
-- 번역 시작 신청: done(저장된 번역 있음) / claimed(내가 번역 담당, claim_id 반환) / busy(번역 중)
-- 신청 유효 시간(120초)은 서버의 AI 호출 제한시간(25초)보다 훨씬 길다 → 이어받는 시점에는 앞 요청이 이미 끝났거나 중단된 상태다.
create function public.claim_translation(m bigint, l text, uid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t uuid; got public.message_translations; n int; cid uuid := gen_random_uuid();
begin
  select thread_id into t from public.messages where id = m;
  if t is null or not exists (select 1 from public.thread_members where thread_id = t and member_id = uid) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.member_suspensions where member_id = uid and until > now()) then raise exception 'suspended'; end if;
  if l not in ('ko','vi','en') then raise exception 'invalid_lang'; end if;
  select * into got from public.message_translations where message_id = m and lang = l;
  if found and got.body is not null then return jsonb_build_object('status','done','body',got.body); end if;
  insert into public.message_translations(message_id, lang, claim_id) values (m, l, cid)
    on conflict (message_id, lang) do update set claimed_at = now(), claim_id = cid
    where public.message_translations.body is null and public.message_translations.claimed_at < now() - interval '120 seconds';
  get diagnostics n = row_count;
  if n = 1 then return jsonb_build_object('status','claimed','claim_id',cid,'text',(select body from public.messages where id = m)); end if;
  select * into got from public.message_translations where message_id = m and lang = l;
  if got.body is not null then return jsonb_build_object('status','done','body',got.body); end if;
  return jsonb_build_object('status','busy');
end $$;

-- 번역 대상 글은 DB의 메시지 본문(claimed 결과의 text)이다. 브라우저가 보낸 글로 남의 메시지 번역을 만들 수 없다.
-- 번역 저장: 신청 번호(claim_id)가 현재 신청과 같고 아직 비어 있을 때만. 이어받기로 무효가 된 옛 신청은 저장할 수 없고, 저장된 번역은 바꾸지 않는다.
create function public.save_translation(m bigint, l text, cid uuid, b text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if b is null or char_length(btrim(b)) not between 1 and 4000 then raise exception 'invalid_body'; end if;
  update public.message_translations set body = btrim(b), done_at = now() where message_id = m and lang = l and body is null and claim_id = cid;
  get diagnostics n = row_count;
  return n = 1;
end $$;
-- 번역 실패(AI 오류·시간 초과) 시 신청을 풀어 바로 다시 시도할 수 있게 한다. 신청 번호가 맞고 아직 비어 있을 때만.
create function public.release_translation(m bigint, l text, cid uuid) returns void language sql security definer set search_path = public as $$
  delete from public.message_translations where message_id = m and lang = l and body is null and claim_id = cid
$$;
revoke all on function public.claim_translation(bigint,text,uuid), public.save_translation(bigint,text,uuid,text), public.release_translation(bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.claim_translation(bigint,text,uuid), public.save_translation(bigint,text,uuid,text), public.release_translation(bigint,text,uuid) to service_role;
