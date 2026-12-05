# WORK_LOG (최근 10개만, 장기 이력은 git)

## 2026-12-05 — 인수인계 대조·기준 문서 일원화
- 요청: 한국·글로벌 기획 인수인계를 저장소 문서와 대조하고 기준 문서·체크리스트로 일원화.
- 변경: docs/PLAN.md 신설(상태 구분·서비스 요약·충돌 C1~C9), CHECKLIST B01~B10 확장, HANDOFF 갱신. CLAUDE.md·결정 문서는 건드리지 않음.
- 지운 것/합친 것: 없음 — 기존 문서 덮어쓰지 않음.
- 검증: 문서만. master·PR #1·feat/skeleton을 직접 읽어 대조.
- 남은 문제: Lee 결정 C1~C5.

## 2026-12-06 — 광장(B05) 결정 기록 + 전체 작업 순서
- 요청: 광장 기본 구성을 결정 문서로 남기고, 전체 작업 순서(8단계)를 규칙에 넣고, 체크리스트 갱신.
- 변경: 결정 문서 0001(한국어·영어, 성별·표현 방향 포함), CLAUDE.md 0절 광장 한 줄·0-1절 작업 순서, docs/CHECKLIST.md 신설, HANDOFF 갱신.
- 지운 것/합친 것: 없음 — 새 결정 기록.
- 검증: 코드 없음(문서만).
- 남은 문제: Lee 승인, 1단계 화면 글 모형.

## 2026-11-10 — 저장소 시작
- 요청: 한국 사이트 프로젝트를 jobi-app과 같은 방식으로 시작(일자리 규칙 제외).
- 변경: CLAUDE.md(공통 규칙 한 곳), AGENTS.md(Codex 검사 기준), HANDOFF.md, WORK_LOG.md, PR 양식, CODEOWNERS, .gitignore.
- 지운 것/합친 것: jobi-app은 같은 규칙이 CLAUDE.md·AGENTS.md에 중복 → 여기서는 CLAUDE.md 한 곳으로 합침. CHATGPT_HANDOFF.md → HANDOFF.md(작업자 이름 제거).
- 검증: 코드 없음(문서만).
- 남은 문제: 앱 뼈대, 자동화, Supabase 결정.
