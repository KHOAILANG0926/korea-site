-- B07 메시지 확장(#65 04): 종류(사진·동영상·파일·음성·통화 기록·일정 제안)·답장·수정·삭제·첨부 정보. 읽음은 기존 thread_members.last_read_at으로 구성원별 계산(칸 추가 없음).
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add column kind text not null default 'text' check (kind in ('text','image','video','file','voice','call','appointment'));
alter table public.messages add column reply_to bigint references public.messages(id) on delete set null;
alter table public.messages add column meta jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and octet_length(meta::text) <= 2000);
alter table public.messages add column edited_at timestamptz;
alter table public.messages add column deleted_at timestamptz;
-- 글: 1~2000자(삭제된 글은 빈 값), 그 밖의 종류는 설명 글이 비어도 되지만 2000자 이내
alter table public.messages add constraint messages_body_rule check (char_length(body) <= 2000 and (kind <> 'text' or deleted_at is not null or char_length(btrim(body)) >= 1));

-- 답장은 같은 대화방 글만, 첨부는 그 대화방 폴더(<대화방 id>/<보낸 사람 id>/…)의 파일만, 일정 제안은 시각이 있어야 한다.
create function public.messages_check_extension() returns trigger language plpgsql as $$
begin
  if new.deleted_at is not null or new.edited_at is not null then raise exception 'invalid_state'; end if;
  if new.reply_to is not null and not exists (select 1 from public.messages r where r.id = new.reply_to and r.thread_id = new.thread_id) then raise exception 'invalid_reply'; end if;
  if new.kind in ('image','video','file','voice') and coalesce(new.meta->>'path', '') !~ ('^' || new.thread_id::text || '/' || new.sender_id::text || '/[^/]+$') then raise exception 'invalid_attachment'; end if;
  if new.kind = 'appointment' and (new.meta->>'at' is null or new.meta->>'state' is distinct from 'pending') then raise exception 'invalid_appointment'; end if;
  return new;
end $$;
create trigger messages_check_extension before insert on public.messages for each row execute function public.messages_check_extension();

-- 받는 사람 알림 글: 종류별 안내(첨부 이름·일정 내용은 알림에 넣지 않는다)
create or replace function public.on_message_created() returns trigger language plpgsql security definer set search_path = public as $$
declare nick text; shown text;
begin
  select nickname into nick from public.profiles where id = new.sender_id;
  shown := case new.kind when 'image' then '사진을 보냈어요' when 'video' then '동영상을 보냈어요' when 'file' then '파일을 보냈어요' when 'voice' then '음성 메시지를 보냈어요' when 'appointment' then '일정을 제안했어요' when 'call' then '통화 기록' else new.body end;
  insert into public.notices (member_id, text, link)
  select tm.member_id, left(coalesce(nick, '') || ': ' || shown, 80), '/chat/' || new.thread_id
    from public.thread_members tm where tm.thread_id = new.thread_id and tm.member_id <> new.sender_id;
  update public.thread_members set last_read_at = new.created_at where thread_id = new.thread_id and member_id = new.sender_id;
  return new;
end $$;

-- 수정: 내 글자 글만, 보낸 지 24시간 안, 정지 회원 불가. 수정하면 저장된 번역은 지운다(옛 번역을 재사용하지 않도록).
-- l: 고친 글의 언어(보낸 글자로 판정, 없으면 그대로). 번역 대상 판정이 옛 언어로 남지 않게 한다.
create function public.edit_message(m bigint, b text, l text default null) returns void language plpgsql security definer set search_path = public as $$
declare msg public.messages;
begin
  select * into msg from public.messages where id = m for update; -- 같은 메시지의 수정·삭제·응답·번역 신청을 차례로(동시 요청이 옛 값을 보고 덮어쓰지 않게)
  if not found or msg.sender_id <> auth.uid() or not public.is_member(msg.thread_id) then raise exception 'forbidden'; end if;
  if public.is_suspended() then raise exception 'suspended'; end if;
  if msg.kind <> 'text' or msg.deleted_at is not null then raise exception 'not_editable'; end if;
  if msg.created_at < now() - interval '24 hours' then raise exception 'edit_window_closed'; end if;
  if b is null or char_length(btrim(b)) not between 1 and 2000 then raise exception 'invalid_body'; end if;
  if l is not null and l !~ '^[a-z]{2}(-[A-Za-z]{2})?$' then raise exception 'invalid_lang'; end if;
  update public.messages set body = btrim(b), lang = coalesce(l, lang), edited_at = now() where id = m;
  delete from public.message_translations where message_id = m;
end $$;
-- 삭제: 내 글만, 언제든. 글자·첨부 정보·번역을 비우고 "삭제된 메시지" 자리만 남긴다(대화 흐름 유지). 정지 회원도 자기 글은 지울 수 있다.
create function public.delete_message(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare msg public.messages;
begin
  select * into msg from public.messages where id = m for update; -- 같은 메시지의 수정·삭제·응답·번역 신청을 차례로(동시 요청이 옛 값을 보고 덮어쓰지 않게)
  if not found or msg.sender_id <> auth.uid() or not public.is_member(msg.thread_id) then raise exception 'forbidden'; end if;
  update public.messages set body = '', meta = '{}'::jsonb, deleted_at = coalesce(deleted_at, now()) where id = m;
  delete from public.message_translations where message_id = m;
end $$;
-- 일정 제안 응답: 제안한 사람이 아닌 대화방 참여자만, 대기 중일 때만 한 번.
create function public.respond_appointment(m bigint, answer text) returns void language plpgsql security definer set search_path = public as $$
declare msg public.messages;
begin
  select * into msg from public.messages where id = m for update; -- 같은 메시지의 수정·삭제·응답·번역 신청을 차례로(동시 요청이 옛 값을 보고 덮어쓰지 않게)
  if not found or msg.kind <> 'appointment' or msg.sender_id = auth.uid() or not public.is_member(msg.thread_id) then raise exception 'forbidden'; end if;
  if public.is_suspended() then raise exception 'suspended'; end if;
  if answer not in ('accepted','declined') then raise exception 'invalid_answer'; end if;
  if msg.deleted_at is not null or msg.meta->>'state' <> 'pending' then raise exception 'not_pending'; end if;
  update public.messages set meta = jsonb_set(meta, '{state}', to_jsonb(answer)) where id = m;
end $$;
revoke all on function public.edit_message(bigint,text,text), public.delete_message(bigint), public.respond_appointment(bigint,text) from public, anon;
grant execute on function public.edit_message(bigint,text,text), public.delete_message(bigint), public.respond_appointment(bigint,text) to authenticated;

-- 번역 신청(#66)이 메시지를 잠그고 읽게 한다: 수정·삭제와 동시에 오면 둘 중 하나가 끝난 뒤 다른 쪽이 진행된다.
-- 그래서 수정 전 본문으로 받은 신청은 수정이 지우고(저장 불가), 수정 뒤 신청은 새 본문을 번역한다. 삭제된 메시지는 번역하지 않는다.
create or replace function public.claim_translation(m bigint, l text, uid uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t uuid; gone timestamptz; got public.message_translations; n int; cid uuid := gen_random_uuid();
begin
  select thread_id, deleted_at into t, gone from public.messages where id = m for share;
  if t is null or not exists (select 1 from public.thread_members where thread_id = t and member_id = uid) then raise exception 'forbidden'; end if;
  if gone is not null then raise exception 'forbidden'; end if;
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
revoke all on function public.claim_translation(bigint,text,uuid) from public, anon, authenticated;
grant execute on function public.claim_translation(bigint,text,uuid) to service_role;
