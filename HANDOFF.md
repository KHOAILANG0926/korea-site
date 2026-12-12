# HANDOFF — 최신 상태 (2026-12-12)

## ① 현재 상태
- 운영: master 13bdaf9, vercel-deploy 3잡 구조(prepare 열쇠·코드 없음 → build 코드·열쇠 없음 → deploy 열쇠·결과물 검증) 운영 중 [기존 기록 — 이슈 #41].
- 작업 그룹 #41(수집 기능 + 승인·작업 프로세스): 이번 항목 d453a0f6 = `scripts/workflow-secrets.test.ts` 보강 — ① 최상위 env 상속(모든 워크플로 최상위 env에 secrets·표현식 금지, build 잡 실제 env = 최상위+잡에 비밀값 없음·쓰는 변수는 모두 그 안에서 채워짐) ② deploy 결과물 검증 단계를 워크플로에서 그대로 꺼내 가짜 tar(정상·심볼릭/하드 링크·../·절대 경로·output 밖·config.json 없음·400MB 초과)로 실제 실행 ③ prepare의 VITE_ 거르기 단계를 가짜 Preview 변수 파일로 실제 실행(비밀값 제거·이름만 출력).
- Preview 변수 최소화 검토: build로 넘어가는 것은 이미 VITE_ 값뿐(시험으로 고정). 남은 최소화는 Vercel Preview 환경에서 쓰지 않는 서버 변수를 지우는 설정 작업(대표 판단, 코드 변경 없음).
- 검증 상세·미확인 목록: docs/CHECKLIST.md.

## ② 다음 할 일 3개
1. 실제 공고 1건 /api/ingest 등록·공개 판정 검증(그룹 #41) — 첫 관리자 지정(PR #56) 운영 적용 완료(migrations-apply 48960072462), `ingest-setup` 성공(48960209339, owner_id 입력), 재배포 성공(48960286560). 남은 것: 보낼 실제 공고 원문과, 수집 열쇠(INGEST_TOKEN — Vercel에만 있음)로 보내는 실행 경로.
2. (대기: 운영) 전체 완료 뒤 complete가 그룹 #41을 닫는 기록 확인(실증 7).
3. 봇 병합 뒤 DB 적용 자동 시작(`approval-gate.mjs` postMergeWorkflows) PR 병합 확인 — PR #56은 병합됐는데 migrations-apply가 돌지 않아 수동 실행했다(GITHUB_TOKEN 병합은 push 트리거를 깨우지 않음).
- 정리(12-12): 중복 PR #53(=#51 병합분)·큐 시험 PR #54·시험 이슈 #45 닫음.

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
