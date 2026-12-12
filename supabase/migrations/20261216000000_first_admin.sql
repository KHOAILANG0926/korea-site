-- 첫 관리자 지정(대표 지시 2026-12-12, 작업 그룹 #41). 병합되면 migrations-apply 가 자동 적용한다.
-- 이유: 권한 변경 함수 admin_set_role 은 관리자만 실행할 수 있어, 관리자가 한 명도 없는 지금은 첫 관리자를 만들 길이 없다.
-- 변경 성격: 데이터 1줄 수정(대표가 지정한 프로필 1개의 role 을 admin 으로) + 관리자 작업 기록 1줄. 구조·정책·함수 변경 없음, 삭제 없음.
-- 그 프로필이 없으면 예외로 전체 취소한다(다른 계정을 대신 올리지 않는다). 시험: npm run test:db (PGlite).
do $$
declare target constant uuid := 'd7eb7e31-ceaf-44ba-a7ca-49a331d0a18e';
begin
  update public.profiles set role = 'admin' where id = target;
  if not found then raise exception 'first_admin: 지정한 프로필이 없음(%)', target; end if;
  insert into public.admin_actions(admin_id, action, target_id, detail)
  values (null, 'set_role', target, jsonb_build_object('role', 'admin', 'by', 'migration 20261216000000_first_admin'));
end $$;
