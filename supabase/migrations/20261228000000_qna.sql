-- 질문/답변(대표 2026-12-27 시안 승인): 질문·답변·도움 됐어요 저장.
-- 변경 성격: 추가(표 3개·함수 8개)와 신고 대상 종류 추가. 기존 표의 자료·권한은 그대로. 데이터 삭제 없음.
-- 읽기·쓰기는 모두 아래 함수로만(표 직접 권한 없음). 비회원은 읽기만. 숨김·차단 관계의 글은 안 보인다.

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null check (topic in ('work', 'visa', 'home', 'health', 'money', 'korean', 'life')),
  title text not null check (char_length(btrim(title)) between 4 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  image_url text check (image_url is null or (char_length(image_url) <= 500 and image_url ~ '^https://[a-z0-9.-]+/storage/v1/object/public/media/')),
  lang text not null default 'ko' check (char_length(lang) between 2 and 5),
  best_id uuid,
  answers int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index questions_new_idx on public.questions (created_at desc) where not hidden;
create index questions_owner_idx on public.questions (owner_id, created_at desc);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  lang text not null default 'ko' check (char_length(lang) between 2 and 5),
  helpful int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index answers_question_idx on public.answers (question_id, created_at);
create index answers_owner_idx on public.answers (owner_id, created_at desc);
alter table public.questions add constraint questions_best_fk foreign key (best_id) references public.answers(id) on delete set null;

create table public.answer_helpful (
  answer_id uuid not null references public.answers(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (answer_id, member_id)
);
create index answer_helpful_member_idx on public.answer_helpful (member_id);

alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.answer_helpful enable row level security;
revoke all on public.questions, public.answers, public.answer_helpful from public, anon, authenticated;

-- 답변·도움 수는 줄이 바뀔 때마다 다시 센다(회원 탈퇴로 지워질 때도 맞게).
create function public.qna_recount() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'answers' then
    update public.questions set answers = (select count(*) from public.answers where question_id = coalesce(new.question_id, old.question_id) and not hidden) where id = coalesce(new.question_id, old.question_id);
  else
    update public.answers set helpful = (select count(*) from public.answer_helpful where answer_id = coalesce(new.answer_id, old.answer_id)) where id = coalesce(new.answer_id, old.answer_id);
  end if;
  return null;
end $$;
create trigger trg_answers_recount after insert or update of hidden or delete on public.answers for each row execute function public.qna_recount();
create trigger trg_helpful_recount after insert or delete on public.answer_helpful for each row execute function public.qna_recount();

-- 쓰는 사람 확인: 로그인·정지 아님.
create function public.qna_writer() returns uuid language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.member_suspensions where member_id = me and until > now()) then raise exception 'suspended'; end if;
  return me;
end $$;

-- 목록: 주제·찾는 말·답 없는 질문만·쪽(한 쪽 per_page건). lead = 고른 답(없으면 도움 많은 답, 답이 없으면 질문 내용)의 앞부분.
create function public.qna_list(p_topic text default null, p_q text default '', p_open boolean default false, p_page int default 1, per_page int default 10) returns jsonb language sql stable security definer set search_path = public as $$
  with vis as (
    select q.* from public.questions q
     where not q.hidden and not public.is_blocked(auth.uid(), q.owner_id)
       and (p_topic is null or q.topic = p_topic) and (not p_open or q.answers = 0)
       and (btrim(coalesce(p_q, '')) = '' or position(public.fold_text(left(btrim(p_q), 80)) in public.fold_text(q.title || ' ' || q.body)) > 0)
  ), pg as (
    select * from vis order by created_at desc, id limit least(greatest(per_page, 1), 30) offset (greatest(least(p_page, 1000), 1) - 1) * least(greatest(per_page, 1), 30)
  )
  select jsonb_build_object('total', (select count(*) from vis), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
    'id', p.id, 'topic', p.topic, 'title', p.title, 'image_url', p.image_url, 'lang', p.lang, 'answers', p.answers, 'created_at', p.created_at,
    'lead', left(coalesce((select a.body from public.answers a where a.question_id = p.id and not a.hidden and not public.is_blocked(auth.uid(), a.owner_id) order by (a.id = p.best_id) desc nulls last, a.helpful desc, a.created_at limit 1), p.body), 160)
  ) order by p.created_at desc, p.id) from pg p), '[]'::jsonb))
$$;

-- 질문 하나 + 답변(고른 답 → 도움 많은 답 → 먼저 쓴 답). 없거나 볼 수 없으면 null.
create function public.qna_get(q uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'topic', x.topic, 'title', x.title, 'body', x.body, 'image_url', x.image_url, 'lang', x.lang, 'created_at', x.created_at, 'best_id', x.best_id,
    'owner_id', x.owner_id, 'owner_name', (select nickname from public.profiles where id = x.owner_id),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'body', a.body, 'lang', a.lang, 'helpful', a.helpful, 'created_at', a.created_at, 'owner_id', a.owner_id, 'owner_name', p.nickname,
        'voted', exists (select 1 from public.answer_helpful h where h.answer_id = a.id and h.member_id = auth.uid())) order by (a.id = x.best_id) desc nulls last, a.helpful desc, a.created_at)
      from public.answers a join public.profiles p on p.id = a.owner_id where a.question_id = x.id and not a.hidden and not public.is_blocked(auth.uid(), a.owner_id)), '[]'::jsonb))
  from public.questions x where x.id = q and not x.hidden and not public.is_blocked(auth.uid(), x.owner_id)
$$;

-- 질문하기: 하루 10개까지(도배 막기).
create function public.qna_ask(p_topic text, p_title text, p_body text default '', p_image text default null, p_lang text default 'ko') returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.qna_writer(); nid uuid;
begin
  if (select count(*) from public.questions where owner_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into public.questions (owner_id, topic, title, body, image_url, lang) values (me, p_topic, btrim(p_title), btrim(coalesce(p_body, '')), nullif(p_image, ''), p_lang) returning id into nid;
  return nid;
end $$;

-- 답하기: 하루 50개까지. 질문한 사람에게 알림(내 질문에 내가 답하면 알림 없음).
create function public.qna_answer(q uuid, p_body text, p_lang text default 'ko') returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.qna_writer(); x public.questions; nid uuid;
begin
  select * into x from public.questions where id = q and not hidden;
  if not found or public.is_blocked(me, x.owner_id) then raise exception 'not_found'; end if;
  if (select count(*) from public.answers where owner_id = me and created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  insert into public.answers (question_id, owner_id, body, lang) values (q, me, btrim(p_body), p_lang) returning id into nid;
  if x.owner_id <> me then insert into public.notices (member_id, text, link) values (x.owner_id, left('💬 ' || x.title, 80), '/qna/' || q); end if;
  return nid;
end $$;

-- 질문한 사람이 답 고르기(다시 누르면 풀림). 자기 답은 고를 수 없다.
create function public.qna_pick(a uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.qna_writer(); x public.answers;
begin
  select * into x from public.answers where id = a and not hidden; if not found then raise exception 'not_found'; end if;
  if x.owner_id = me then raise exception 'self'; end if;
  update public.questions set best_id = case when best_id = a then null else a end where id = x.question_id and owner_id = me and not hidden;
  if not found then raise exception 'forbidden'; end if;
end $$;

-- 도움 됐어요(다시 누르면 취소). 자기 답에는 못 누른다.
create function public.qna_helpful(a uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.qna_writer(); o uuid;
begin
  select owner_id into o from public.answers where id = a and not hidden; if not found or public.is_blocked(me, o) then raise exception 'not_found'; end if;
  if o = me then raise exception 'self'; end if;
  delete from public.answer_helpful where answer_id = a and member_id = me;
  if not found then insert into public.answer_helpful (answer_id, member_id) values (a, me); end if;
end $$;

-- 내리기: 쓴 사람 또는 직원·관리자. 줄은 지우지 않고 숨긴다. x = 질문 번호 또는 답변 번호.
create function public.qna_remove(x uuid) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  update public.questions set hidden = true where id = x and (owner_id = me or public.is_staff()); get diagnostics n = row_count;
  if n = 0 then
    update public.answers set hidden = true where id = x and (owner_id = me or public.is_staff()); get diagnostics n = row_count;
    if n = 0 then raise exception 'forbidden'; end if;
    update public.questions set best_id = null where best_id = x;
  end if;
end $$;

-- 번역할 글(서버 번역 함수가 요청자 권한으로 읽는다): 목록이면 제목·앞부분, full이면 질문·답변 전체.
create function public.qna_texts(ids uuid[], p_full boolean default false) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select unnest(case when p_full
      then array[d ->> 'title', d ->> 'body'] || array(select e ->> 'body' from jsonb_array_elements(d -> 'answers') e)
      else array[d ->> 'title', left(coalesce(d -> 'answers' -> 0 ->> 'body', d ->> 'body'), 160)] end) t
    from (select public.qna_get(i) d from unnest(ids[1:30]) i) s where d is not null) u where btrim(coalesce(t, '')) <> ''
$$;

revoke all on function public.qna_recount(), public.qna_writer(), public.qna_list(text, text, boolean, int, int), public.qna_get(uuid), public.qna_ask(text, text, text, text, text), public.qna_answer(uuid, text, text),
  public.qna_pick(uuid), public.qna_helpful(uuid), public.qna_remove(uuid), public.qna_texts(uuid[], boolean) from public, anon, authenticated;
grant execute on function public.qna_list(text, text, boolean, int, int), public.qna_get(uuid), public.qna_texts(uuid[], boolean) to anon, authenticated;
grant execute on function public.qna_ask(text, text, text, text, text), public.qna_answer(uuid, text, text), public.qna_pick(uuid), public.qna_helpful(uuid), public.qna_remove(uuid) to authenticated;

-- 신고 대상에 질문·답변 추가(기존 세 가지는 그대로).
alter table public.reports drop constraint reports_target_kind_check;
alter table public.reports add constraint reports_target_kind_check check (target_kind in ('member', 'message', 'listing', 'question', 'answer'));
