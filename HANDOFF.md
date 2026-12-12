# HANDOFF — 최신 상태 (2026-12-12)

## ① 현재 상태
- 운영: master 13bdaf9, vercel-deploy 3잡 구조(prepare 열쇠·코드 없음 → build 코드·열쇠 없음 → deploy 열쇠·결과물 검증) 운영 중 [기존 기록 — 이슈 #41].
- 작업 그룹 #41(수집 기능 + 승인·작업 프로세스): 이번 항목 d453a0f6 = `scripts/workflow-secrets.test.ts` 보강 — ① 최상위 env 상속(모든 워크플로 최상위 env에 secrets·표현식 금지, build 잡 실제 env = 최상위+잡에 비밀값 없음·쓰는 변수는 모두 그 안에서 채워짐) ② deploy 결과물 검증 단계를 워크플로에서 그대로 꺼내 가짜 tar(정상·심볼릭/하드 링크·../·절대 경로·output 밖·config.json 없음·400MB 초과)로 실제 실행 ③ prepare의 VITE_ 거르기 단계를 가짜 Preview 변수 파일로 실제 실행(비밀값 제거·이름만 출력).
- Preview 변수 최소화 검토: build로 넘어가는 것은 이미 VITE_ 값뿐(시험으로 고정). 남은 최소화는 Vercel Preview 환경에서 쓰지 않는 서버 변수를 지우는 설정 작업(대표 판단, 코드 변경 없음).
- 작업 큐 전체 경로 시험(이슈 #45): docs/INGEST.md 끝에 `- 작업 큐 시험 완료(2026-12-11)` 한 줄 추가(문서만). 이 실행에서 상자 검사(sandbox-run.sh)는 권한 설정(작업 폴더 밖 읽기 차단)으로 실행되지 못함 [직접 확인].
- 검증 상세·미확인 목록: docs/CHECKLIST.md.

## ② 다음 할 일 3개
1. (대기: 대표) GitHub Secrets에 Claude 열쇠(ANTHROPIC_API_KEY 또는 CLAUDE_CODE_OAUTH_TOKEN) — 실증 3·5가 이것에 막힘.
2. (대기: 대표 #50) ingest-setup `owner_id` 경로 병합 뒤 관리자 프로필 id로 재실행 → 실제 공고 1건 /api/ingest 검증.
3. (대기: 운영) 전체 완료 뒤 complete가 그룹 #41을 닫는 기록 확인(실증 7).

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
