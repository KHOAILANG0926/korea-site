# HANDOFF — 최신 상태 (2026-12-12)

## ① 현재 상태
- master 44d2a1f(PR #50 병합) 기준. 작업 그룹 #41(수집 기능 + 승인·작업 프로세스 적용) 진행 중 — 체크리스트가 작업 상태.
- 이번 변경(작업 항목 d453a0f6): `scripts/workflow-secrets.test.ts`의 vercel-deploy 시험 강화 — ① 최상위 env(모든 잡에 상속)는 공개 상수만·build는 상속받은 VERCEL_CLI 사용 ② deploy의 결과물(tar) 검증 단계 본문을 꺼내 실제 실행(정상·심볼릭 링크·하드 링크·output 밖 경로·../·절대 경로·config.json 없음) ③ Preview 변수 최소화 검토 — prepare의 VITE_ 거르기 단계를 실제 실행해 미리보기·운영 모두 VITE_ 값만 build로 넘어감을 확인. 워크플로 자체는 바꾸지 않음.
- 플랫폼 뼈대: `src/platform`(공통) / `src/blocks/*` / `src/app/registry.ts`, 경계 검사 CI 필수. 세부 미확인 목록은 docs/CHECKLIST.md.

## ② 다음 할 일 3개
1. (대기: 대표) GitHub Secrets에 Claude 열쇠(ANTHROPIC_API_KEY 또는 CLAUDE_CODE_OAUTH_TOKEN) — 실증 3·5와 독립 검증 실행이 이것에 막혀 있음.
2. (대기: 운영) 실증 7 — 운영 배포 성공 뒤 complete가 그룹을 닫는 기록 확인.
3. (선택) Vercel Preview 환경 변수 자체 정리는 Vercel 설정 작업이라 코드로 하지 않음 — build로는 이미 VITE_만 넘어감(시험이 강제).

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
