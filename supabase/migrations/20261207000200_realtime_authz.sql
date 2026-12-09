-- 실시간 연결(Realtime) 접근 제한. 클라이언트는 비공개(private) 채널로만 접속한다.
-- 주제 규칙: 'thread:<대화방 id>'(통화 신호) = 그 대화방 참여 회원만 듣고 보낼 수 있음 / 'app'(접속자 표시) = 로그인 회원.
-- 그 밖의 주제는 모두 거절(기본 거절). realtime.messages는 Supabase Realtime 서비스가 만들고 소유하는 표(RLS도 서비스가 켬)라
-- 이 파일은 정책만 만든다(표 변경 금지 — Supabase 문서). 표가 아직 없으면 Realtime에 한 번 접속한 뒤 적용한다(realtime-init).

create policy rt_topic_read on realtime.messages for select to authenticated using (
  case
    when realtime.topic() ~ '^thread:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.is_member(substr(realtime.topic(), 8)::uuid)
    when realtime.topic() = 'app' then true
    else false
  end);
create policy rt_topic_write on realtime.messages for insert to authenticated with check (
  case
    when realtime.topic() ~ '^thread:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.is_member(substr(realtime.topic(), 8)::uuid)
    when realtime.topic() = 'app' then true
    else false
  end);
