# HANDOFF — 최신 상태 (2026-12-05)

## ① 현재 상태
- 저장소: KHOAILANG0926/korea-site (비공개). 규칙·작업 기록·결정 문서·체크리스트만 있음.
- 앱 코드: PR #1 브랜치에 1차 앱(`src/`, React+Vite+TS, 로컬 저장·DB 미연결, 언어 ko/vi/en, 통화 구현). 예전 골격 feat/skeleton은 재사용 안 함(JOBI DB 직결).
- 1차 구현 지시 받음(2026-12-05). 설계 docs/BLUEPRINT.md, 체크리스트 docs/CHECKLIST.md.
- 지금 단계: 전체 서비스 기본 구조 설계(CLAUDE.md 0-1절 1~2단계). 진행 상태는 docs/CHECKLIST.md.
- PR #1 하나에 광장 결정(독립 핵심 서비스)·0002 사업 방향 변경 안건·PLAN.md·체크리스트가 들어 있음 — 대표 승인 대기.

## ② 다음 할 일 3개
1. DB 없이 계속: 화면 다듬기, 시험 확충, 이미지 자리(대표 원본 받으면 designAssets.ts), 통화 UI 보완.
2. 대표가 Supabase 새 프로젝트·Secrets 등록(CHECKLIST 하단) 하면: 마이그레이션 PR → 로컬 어댑터를 DB 어댑터로 교체(`src/core/index.ts`).
3. 번역 제공자·TURN 키 결정(docs/RESEARCH-infra.md).
대기: PR #1 승인(기준 문서+구현), 위 대표 조치. 기존 골격 feat/skeleton은 그대로 보존(재사용 안 함).

## ③ 필수 규칙
CLAUDE.md 전체. 특히 0-1절 작업 순서, 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), 수평 전개, PC 저장 금지.
