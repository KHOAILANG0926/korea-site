-- 메인 AI 검색(대표 2026-12-14): AI가 검색어를 '찾을 조건'(서비스·검색어·지역·칸)으로 바꾼 결과를 저장·재사용한다.
-- 새 표를 만들지 않고 공고 번역 저장 표(text_translations)와 신청·저장·풀기 함수를 그대로 쓴다: 같은 검색어는 AI를 한 번만 부르고(저장 재사용),
-- 같은 검색어를 동시에 찾아도 한 요청만 AI를 부른다(신청). 구분은 lang 칸의 'intent' 한 값(번역 언어 ko·vi·en와 섞이지 않음).
-- 해시는 서버가 'intent:v1' + 검색어 + 칸 목록으로 만든다(공고 번역 해시와 겹치지 않음).
alter table public.text_translations drop constraint text_translations_lang_check;
alter table public.text_translations add constraint text_translations_lang_check check (lang in ('ko', 'vi', 'en', 'intent'));

create or replace function public.claim_text_translation(h text, l text) returns jsonb language plpgsql security definer set search_path = public as $$
declare got public.text_translations; n int; cid uuid := gen_random_uuid();
begin
  if h !~ '^[0-9a-f]{64}$' or l not in ('ko', 'vi', 'en', 'intent') then raise exception 'invalid'; end if;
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
revoke all on function public.claim_text_translation(text, text) from public, anon, authenticated;
grant execute on function public.claim_text_translation(text, text) to service_role;
