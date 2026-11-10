# HANDOFF — 최신 상태 (2026-11-11)

## ① 현재 상태
- 저장소: KHOAILANG0926/korea-site (비공개, 2026-11-10 Lee 생성). 규칙·작업 기록 틀만 있음.
- 앱 코드: feat/skeleton 브랜치 — 메뉴 5칸, 가입(닉네임·성별·국적·비자·지역), 글쓰기·댓글, 회사 후기(숫자 요약), 일자리(비자 거르기, E-9·E-8 안내). 저장은 지금 이 기기 안(lib/store.ts 한 곳) → Supabase로 교체 예정. 배포: 데모 성공(Vercel korea-site 프로젝트). DB: 설계만(supabase/pending/20261111_ks_core.sql, 결정 문서 docs/decisions/ko/0001), 운영 미적용.
- 디자인(Lee 2026-11-11): Việc gần Bạn 기존 한국 페이지(/viec-han-quoc 승인 시안) 모양을 따른다(src/koreaHome.css는 그 CSS 복사본).
- Lee 결정(채팅 2026-11-10): 방향은 CLAUDE.md 0절 — 나라·국적 구분 없는 해외 일자리 겸 커뮤니티, 베트남 사람부터·한국 내용부터, 폰 기준 한 벌, 지금은 Việc gần Bạn 안 구성원·떼어내기 쉽게.

## ② 다음 할 일 3개
1. Lee가 데모 보고 수정 지시 → 반영.
2. DB 설계 Lee 확인 → migrations로 옮겨 적용 → store.ts를 Supabase로 교체, Việc gần Bạn 로그인 연결.
3. 자동화(PR 검사·봇 병합·Codex 검토)와 첫 글 채우기(생활·비자 안내, 페이스북 구인 글 수집).

## ③ 필수 규칙
CLAUDE.md 전체. 특히 보고 검증 규정([직접 확인]/[기존 기록]/[추정]), 수평 전개, 완료 = 운영 배포+화면 확인, PC 저장 금지.
