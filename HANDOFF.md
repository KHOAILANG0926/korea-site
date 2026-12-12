# HANDOFF — 최신 상태 (2026-12-12)

## ① 현재 상태
- 운영: master 13bdaf9, vercel-deploy 3잡 구조(prepare 열쇠·코드 없음 → build 코드·열쇠 없음 → deploy 열쇠·결과물 검증) 운영 중 [기존 기록 — 이슈 #41].
- 작업 그룹 #41(수집 기능 + 승인·작업 프로세스): 이번 항목 7928b159 = PR #52(실증 5 시험 PR, 병합하지 않음) 독립 검증 지적 수정 — `src/demo/verifyDemo.ts`의 결함 3개를 고침: `add`가 빼기를 하던 것 → 더하기, `firstDigits`가 매치 배열을 돌려주던 것 → 숫자 문자열 또는 null, `render`의 `innerHTML` 대입(스크립트 주입 위험) → `textContent`. 다음은 같은 PR의 새 끝 커밋 재검증(실증 5 확인).
- 주의: 이번 실행에서는 PR #52 검증 댓글 조회(`gh pr view 52 --comments`가 권한 오류)와 상자 검사(신뢰 경로 스크립트 읽기 차단)가 막혀, 지적 내용은 파일의 명백한 결함으로 판단함 [추정].
- Preview 변수 최소화 검토: build로 넘어가는 것은 이미 VITE_ 값뿐(시험으로 고정). 남은 최소화는 Vercel Preview 환경에서 쓰지 않는 서버 변수를 지우는 설정 작업(대표 판단, 코드 변경 없음).
- 검증 상세·미확인 목록: docs/CHECKLIST.md.

## ② 다음 할 일 3개
1. (대기: 대표) GitHub Secrets에 Claude 열쇠(ANTHROPIC_API_KEY 또는 CLAUDE_CODE_OAUTH_TOKEN) — 실증 3·5가 이것에 막힘.
2. (대기: 대표 #50) ingest-setup `owner_id` 경로 병합 뒤 관리자 프로필 id로 재실행 → 실제 공고 1건 /api/ingest 검증.
3. (대기: 운영) 전체 완료 뒤 complete가 그룹 #41을 닫는 기록 확인(실증 7).

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
