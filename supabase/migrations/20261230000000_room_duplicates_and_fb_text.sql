-- 방 중복 글 휴지통·Facebook 화면 글자 빼기(대표 지시 2026-12-27 "중복 숨기고 글 정리"). 표 구조·권한은 그대로이고 줄을 지우지 않는다.
-- ① 같은 방을 다시 올린 글 6건: 글(과 사진)을 직접 대조해 같은 방으로 확인한 쌍만(글이 비슷해도 사진 속 방이 다른 신림동 두 건은 그대로 둔다).
--    관리자 휴지통과 같은 모양(숨김 + attrs.trashed)이라 관리자 화면에서 되살릴 수 있다. 남기는 글이 공개 중일 때만 숨긴다(둘 다 안 보이는 일이 없게).
update public.listings d
set hidden = true,
    attrs = d.attrs || jsonb_build_object('trashed', jsonb_build_object('by', null, 'at', now(), 'reason', '중복: 같은 방 글 ' || k.id, 'was_hidden', false))
from (values
  ('9d795bd6-863e-45ed-9b57-6c6f04c706fb'::uuid, '7086973f-12cf-4db3-b31d-619d5bc1afbd'::uuid), -- 관악산역(남기는 글이 더 최근·번지 있음)
  ('9e7baf60-7881-4843-a48a-41d8ecf118ef', 'edf91f58-0860-4019-a3bf-7d1fa0f5b892'),             -- 의정부역
  ('6111ecb8-502d-48df-966d-46b74c55521e', '602a4ee7-5249-4a79-bd73-4cf8c916d2de'),             -- 청주(남기는 글에 번지 있음)
  ('9ecb51fc-d5e8-478c-9d58-787bd67f7883', '338c5314-1567-4a3c-9f06-6c234ec50105'),             -- 서울대벤처타운역 200/48
  ('974eec2e-843c-4885-9ad5-4641f3052f88', '338c5314-1567-4a3c-9f06-6c234ec50105'),
  ('312cd973-58bc-4175-a4dc-0761cf39e450', 'aaea1b66-329e-437b-bcc3-0ee9a2474c31')              -- 서울대벤처타운역 100/37
) as p(dup, keep)
join public.listings k on k.id = p.keep and not k.hidden
where d.id = p.dup and d.kind = 'room' and not d.hidden and not d.attrs ? 'trashed';

-- ② 본문에 섞여 들어온 Facebook 화면 글자: 맨 앞의 '글쓴이 이름·몇 시간 전, 게시물 보기·날짜' 머리와 맨 끝의 '번역 보기·영상 재생 오류 안내'만 뺀다.
--    수집 당시 원문은 기존 트리거(listings_touch)가 attrs.source_text 에 그대로 보관한다.
update public.listings l
set description = c.t
from (
  select id, regexp_replace(regexp_replace(description,
    '^[^\n]{1,80}\n[^\n]*게시물 보기\n\d{4}년[^\n]*\n[^\n]{1,20}\n[\s\u00a0]*·\s*\n', ''),
    '\s*\n번역 보기(\s*죄송합니다\. 이 동영상을 재생하는 중 문제가 발생했습니다\.(\s*더 알아보기)?)?\s*$', '') as t
  from public.listings where attrs->>'source' = 'facebook'
) c
where l.id = c.id and c.t <> l.description and btrim(c.t) <> '';
