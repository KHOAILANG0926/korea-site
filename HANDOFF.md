# HANDOFF — 최신 상태 (2026-12-07)

## ① 현재 상태
- 저장소: KHOAILANG0926/korea-site. 브랜치 `docs/b05-plaza`(PR #1)에 기본 플랫폼 뼈대: `src/platform`(공통) / `src/blocks/*`(main·jobs·living·plaza·finance·chat·me) / `src/app/registry.ts`. 경계 검사 CI 필수.
- 데이터: `Repo` 인터페이스(`platform/data`) — LocalRepo(시험)·SupabaseRepo(실제, 서버에 대해 미실행). 스키마·RLS는 `supabase/migrations/`, PGlite 시험 통과.
- 검증 상세·미확인 목록: docs/CHECKLIST.md. JOBI와 무관한 전용 Supabase 프로젝트는 아직 없음.

## ② 다음 할 일 3개
1. (실행 가능) Supabase Realtime 기반 통화 신호 어댑터, 번역 제공자 자리 연결, 화면 다듬기.
2. (실행 가능) 실제 DB용 e2e 스크립트 작성(서비스 키로 시험 회원 생성, 두 회원·두 기기 검증) — 프로젝트 생기면 즉시 실행.
3. 이미지 자리(대표 원본 받으면 `platform/theme/designAssets.ts`).
대기: 대표 조치(Supabase 새 프로젝트·Secrets·Google OAuth — CHECKLIST 하단), PR #1 승인.

## ③ 필수 규칙
CLAUDE.md 전체. 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), PC에 키·데이터 저장 금지, JOBI 영향 금지.
