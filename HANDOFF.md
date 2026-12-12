# HANDOFF — 최신 상태 (2026-12-12)

## ① 현재 상태
- 운영: master 13bdaf9, vercel-deploy 3잡 구조(prepare 열쇠·코드 없음 → build 코드·열쇠 없음 → deploy 열쇠·결과물 검증) 운영 중 [기존 기록 — 이슈 #41].
- 작업 그룹 #41(수집 기능 + 승인·작업 프로세스): 이번 항목 d453a0f6 = `scripts/workflow-secrets.test.ts` 보강 — ① 최상위 env 상속(모든 워크플로 최상위 env에 secrets·표현식 금지, build 잡 실제 env = 최상위+잡에 비밀값 없음·쓰는 변수는 모두 그 안에서 채워짐) ② deploy 결과물 검증 단계를 워크플로에서 그대로 꺼내 가짜 tar(정상·심볼릭/하드 링크·../·절대 경로·output 밖·config.json 없음·400MB 초과)로 실제 실행 ③ prepare의 VITE_ 거르기 단계를 가짜 Preview 변수 파일로 실제 실행(비밀값 제거·이름만 출력).
- Preview 변수 최소화 검토: build로 넘어가는 것은 이미 VITE_ 값뿐(시험으로 고정). 남은 최소화는 Vercel Preview 환경에서 쓰지 않는 서버 변수를 지우는 설정 작업(대표 판단, 코드 변경 없음).
- 검증 상세·미확인 목록: docs/CHECKLIST.md.

## ② 다음 할 일 3개
1. (대기: 대표 Approve) 첫 관리자 지정 PR — `supabase/migrations/20261216000000_first_admin.sql`(대표가 지정한 프로필 1개만 admin, 관리자 작업 기록 1줄). 관리자가 한 명도 없어 `admin_set_role`로는 첫 관리자를 만들 수 없었다.
2. 위 PR 병합·migrations-apply 성공 뒤: `ingest-setup`을 `owner_id`=같은 프로필 id로 실행 → vercel-deploy 재실행 → 실제 공고 1건을 /api/ingest로 등록해 공개 판정까지 검증(그룹 #41).
3. (대기: 운영) 전체 완료 뒤 complete가 그룹 #41을 닫는 기록 확인(실증 7).
- 정리(12-12): 중복 PR #53(=#51 병합분)·큐 시험 PR #54·시험 이슈 #45 닫음. Claude 열쇠는 GitHub Secrets에 들어가 실증 3·5 완료(이슈 #41).

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
