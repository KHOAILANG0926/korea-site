# 전체 진행 체크리스트

갱신: 2026-12-05. 규칙: CLAUDE.md. 기준: docs/PLAN.md, 설계: docs/BLUEPRINT.md, 조사: docs/RESEARCH-infra.md.
문서 작성은 구현 완료가 아니다. 칸 표시: ✔ 완료 / ◐ 일부(로컬 저장) / – 시작 전 / ⛔ 막힘(사유).
"작동"은 실제 브라우저 점검(e2e/smoke.mjs·flows.mjs, 시험 모드) 결과. "DB"는 전용 Supabase 연결 뒤에만 가능한 부분. 배포 검증은 운영 도메인 확인 전까지 비움.

## B01~B10 (1차 구현 기준, 대표 지시 2026-12-05)
| 번호 | 항목 | 문서 | 구현 | 작동 | 서비스 연결 | 필수 검사 | 배포 검증 | DB 필요 |
|---|---|---|---|---|---|---|---|---|
| B01 | 전체 서비스 구성 | ✔ | ✔ 4서비스+공통 탭·라우트 분리 | ✔ | ◐ 대화·검색·관심으로 연결 | ◐ 로컬 | – | 서버 저장 |
| B02 | 메인 | ✔ | ◐ 통합 검색·서비스 진입(기본 검색) | ✔ | ✔ | ◐ | – | AI 검색 |
| B03 | 일자리 | ✔ | ◐ 등록·목록·관심·대화 연결 | ✔ | ✔ 대화 | ◐ | – | JOBI 한국 공고 읽기, 지원, 번역 |
| B04 | 생활 | ✔ | ◐ 숙소·중고·상점 등록·목록 | ✔ | ✔ 대화 | ◐ | – | 이미지 업로드, 서버 저장 |
| B05 | 광장 | ✔(PR #1 승인 대기) | ◐ 캐릭터·무대·사람 찾기·1:1·자유방 | ✔ | ✔ | ◐ | – | 실시간 접속자, 서버 저장 |
| B06 | 송금·금융 | ✔ | ◐ 준비 중 화면만(자금 코드 없음) | ✔ | – | ◐ | – | 법적 요건 확인 후 |
| B07 | 대화 | ✔ | ◐ 개인·그룹·채용·거래, 친구, 차단·신고, 1:1 음성·영상 | ✔ 두 탭 통화 connected | ✔ | ◐ | – | 실시간 서버, TURN, 그룹 통화 |
| B08 | 내 정보 | ✔ | ◐ 회원·구직·사업자·친구·차단·활동 | ✔ | ✔ | ◐ | – | 실제 인증, 사진 |
| B09 | 공통 기능 | ✔ | ◐ 언어·국가, 신고, 알림, 검색 공통 | ✔ | ✔ | ◐ | – | 번역 서버, 푸시 |
| B10 | 연결 구조 | ✔ | ◐ 서비스별 화면 묶음·오류 경계, `kind:id` 참조 | ✔ | ✔ | ◐ | – | 독립 DB |

## 작업 단계(지시 3절)
1 확인 ✔ / 2 기준 반영 ✔ / 3 재사용 구분 ✔ / 4 연결·업무 흐름 ✔ / 5 블록·데이터 ✔(초안, DB는 전용 프로젝트) / 6 기본 화면·기능 ◐(로컬 저장으로 구현) / 7 실제 화면 검증 ◐(로컬 브라우저 점검 통과, 운영 확인 전) / 8 보완 – 

## 구조 (2026-12-07 뼈대 개편)
- `src/platform/`(공통: 회원·권한·국가/언어·i18n·데이터 접근·통화·신고·관리자·등록 화면) / `src/blocks/<main|jobs|living|plaza|finance|chat|me>/`(서비스) / `src/app/registry.ts`(서비스 목록 한 곳).
- 경계는 `scripts/check-boundaries.mjs`(CI 필수): 블록→다른 블록·app 금지, platform→blocks·app 금지, supabase·브라우저 저장소는 `platform/data`에서만. 새 서비스 = 블록 폴더 + registry 한 줄.
- 데이터는 `Repo`(비동기) 한 곳: 시험용 `LocalRepo`(브라우저 저장소), 실제용 `SupabaseRepo`(VITE_SUPABASE_URL·ANON_KEY가 있으면 자동 선택).

## 검증 결과 [직접 확인, 2026-12-07, 시험 모드(브라우저 저장소) 기준]
- typecheck·경계 검사·vitest 21개·`npm run test:db`(PGlite로 RLS·함수·트리거)·build 통과.
- `e2e/smoke.mjs` 11/11, `e2e/flows.mjs` 13/13: 등록→내 정보, 검색→상세, 관심→목록→상세, 상세→1:1 대화, 알림→대화, 광장→친구 요청·수락, 차단, 두 탭 1:1 통화 connected.
- **미확인(전용 Supabase 프로젝트가 없어 못 함)**: 실제 가입·Google 로그인, 실제 DB 읽기/쓰기, 다른 기기·다른 회원 간 데이터 공유, 실시간 대화, 마이그레이션 실제 적용, 이미지 업로드, 다른 기기 통화(신호 교환은 아직 같은 브라우저용 BroadcastChannel), Vercel 배포·접속, 모바일 실기기. SupabaseRepo는 타입 검사만 통과했고 실제 서버에 대해 실행한 적 없음.
- 공통 실시간 연결(`platform/data/realtime.ts`): 대화·알림 변경, 광장 접속자(presence), 통화 신호가 한 구조를 쓴다(로컬 구현 시험 통과, Supabase 구현은 서버에 대해 미확인).
- 배포 [직접 확인]: Vercel 배포 자체는 성공(예: https://korea-site-qkk6o1a6u-mshw1895-6089s-projects.vercel.app). 그러나 외부 접속은 Vercel 로그인 보호(302→vercel.com/sso-api)로 막혀 있음 → 대표 조치 0번.
- 통화 신호·접속자 채널은 비공개 채널 + `realtime.messages` 정책(대화방 참여 회원만)으로 제한. 정책 논리는 PGlite 시험 통과, **실제 Supabase 서버에서의 접근 검증은 미확인**(프로젝트 생성 뒤 실행).
- 미구현: 번역 제공자, 그룹 통화(LiveKit), 푸시, 송금·금융 실거래, JOBI 한국 공고 읽기, 디자인 이미지.

## 대표 조치 (순서대로)
0. (완료 2026-12-07, 대표 승인) Vercel 로그인 보호 해제는 배포 워크플로가 이 프로젝트에 한해 처리함. 배포 뒤 접속 확인(메인·스크립트·하위 경로 200) 통과 [직접 확인: 배포 실행 47873094076].
1. supabase.com에서 **새 조직(무료)** 만들고 그 안에 새 프로젝트 생성(JOBI 조직과 분리해 청구·장애 분리). 지역은 서울(ap-northeast-2) 권장. 무료 등급 한도는 공식 가격 페이지에서 확인(조사 자료는 2개 프로젝트·DB 500MB·1주 비활동 시 일시정지).
2. GitHub korea-site → Settings → Secrets → Actions에 등록: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`. 값은 채팅에 붙이지 않는다.
3. Google 로그인: Google Cloud에서 OAuth 클라이언트(웹)를 만들고, Supabase → Authentication → Providers → Google에 입력, Supabase 리디렉션 URL에 배포 주소를 추가.
4. 등록했다고만 알려 주시면 마이그레이션(이미 `supabase/migrations/`에 있음)은 master 병합 때 `migrations-apply`가 자동 적용하고, 실제 DB 대상 검증을 진행한다.

## 승인 링크
- PR #1(광장 독립·0002 사업 방향 변경 안건·기준 문서·이 구현): https://github.com/KHOAILANG0926/korea-site/pull/1
