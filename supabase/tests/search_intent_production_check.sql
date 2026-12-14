-- 운영 확인 SQL(읽기 전용): search_intent 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if not exists (select 1 from pg_constraint where conname = 'text_translations_lang_check' and conrelid = 'public.text_translations'::regclass and pg_get_constraintdef(oid) like '%intent%') then missing := missing || '저장 표가 검색 조건(intent)을 받지 않음'::text; end if;
  if not exists (select 1 from pg_class where oid = to_regclass('public.text_translations') and relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_table_privilege('anon', 'public.text_translations', 'select') or has_table_privilege('authenticated', 'public.text_translations', 'select') then missing := missing || '저장 표를 회원·익명이 읽음'::text; end if;
  if has_function_privilege('anon', 'public.claim_text_translation(text,text)', 'execute') or has_function_privilege('authenticated', 'public.claim_text_translation(text,text)', 'execute') then missing := missing || '회원·익명이 신청 함수 실행 가능(서버 전용이어야 함)'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(AI 검색 조건 저장): %', array_to_string(missing, ' / '); end if;
end $$;
