-- 운영 확인 SQL(읽기 전용): qna 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}'; t text; f text;
begin
  foreach t in array array['questions', 'answers', 'answer_helpful'] loop
    if to_regclass('public.' || t) is null then missing := missing || ('표 없음: ' || t); continue; end if;
    if exists (select 1 from pg_class where oid = to_regclass('public.' || t) and not relrowsecurity) then missing := missing || ('RLS 꺼짐: ' || t); end if;
    if has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete') or has_table_privilege('authenticated', 'public.' || t, 'select, insert, update, delete') then missing := missing || ('표 직접 권한이 있음: ' || t); end if;
  end loop;
  foreach f in array array['qna_ask(text,text,text,text,text)', 'qna_answer(uuid,text,text)', 'qna_pick(uuid)', 'qna_helpful(uuid)', 'qna_remove(uuid)'] loop
    if to_regprocedure('public.' || f) is null then missing := missing || ('함수 없음: ' || f);
    elsif has_function_privilege('anon', 'public.' || f, 'execute') or not has_function_privilege('authenticated', 'public.' || f, 'execute') then missing := missing || ('쓰기 함수 권한이 다름: ' || f); end if;
  end loop;
  foreach f in array array['qna_list(text,text,boolean,integer,integer)', 'qna_get(uuid)', 'qna_texts(uuid[],boolean)'] loop
    if to_regprocedure('public.' || f) is null then missing := missing || ('함수 없음: ' || f);
    elsif not has_function_privilege('anon', 'public.' || f, 'execute') then missing := missing || ('비회원이 못 읽음: ' || f); end if;
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'reports_target_kind_check' and pg_get_constraintdef(oid) like '%question%') then missing := missing || '신고 대상에 질문 없음'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(질문/답변): %', array_to_string(missing, ' / '); end if;
  perform public.qna_list();
end $$;
