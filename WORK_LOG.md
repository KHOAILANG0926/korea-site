# WORK_LOG (최근 10개만, 장기 이력은 git)

## 2026-11-11 — 화면 작동 + DB 설계 초안
- 요청: Lee 수면 중 뼈대를 묻지 말고 끝까지.
- 변경: 저장 한 곳(lib/store.ts), 가입·글쓰기·댓글·회사 후기·일자리 화면 작동, DB 설계 SQL(적용 안 함)·결정 문서 0001, 글쓰기 버튼이 내용 가리던 문제(아래 여백).
- 지운 것/합친 것: useVisa 임시 저장을 store 한 곳으로 합침, 잔업 표시 글자 OT_LABEL 한 곳.
- 검증: build 통과, 폰 화면에서 가입→글→댓글→후기 흐름 자동 실행 오류 0, SQL은 임시 DB에서 실행(E-9 일자리 막힘 확인).
- 남은 문제: 운영 DB 적용·로그인 연결은 Lee 확인 후.

## 2026-11-10 — 1단계 화면 뼈대
- 요청: Lee가 자는 동안 큰 뼈대 만들기.
- 변경: React+Vite+TS 앱, 메뉴 5칸(Trang chủ·Cộng đồng·Công ty·Việc làm·Tôi), 비자 고르기(E-9·E-8이면 일자리 대신 회사 바꾸기 안내), 폰 기준 + PC 2열, 빈 상태(가짜 글 없음), Vercel 배포 장치.
- 지운 것/합친 것: 없음 — 새 저장소 첫 코드. 메뉴·비자 판단은 각각 lib/nav.ts·lib/visa.ts 한 곳.
- 검증: npm run build(tsc 포함) 통과, 폰 390px·PC 1366px 화면 찍어 확인.
- 남은 문제: VERCEL_TOKEN 등록 후 데모 링크, DB 설계(2단계).

## 2026-11-10 — 저장소 시작
- 요청: 한국 사이트 프로젝트를 jobi-app과 같은 방식으로 시작(일자리 규칙 제외).
- 변경: CLAUDE.md(공통 규칙 한 곳), AGENTS.md(Codex 검사 기준), HANDOFF.md, WORK_LOG.md, PR 양식, CODEOWNERS, .gitignore.
- 지운 것/합친 것: jobi-app은 같은 규칙이 CLAUDE.md·AGENTS.md에 중복 → 여기서는 CLAUDE.md 한 곳으로 합침. CHATGPT_HANDOFF.md → HANDOFF.md(작업자 이름 제거).
- 검증: 코드 없음(문서만).
- 남은 문제: 앱 뼈대, 자동화, Supabase 결정.
