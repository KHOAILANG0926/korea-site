# 1차 구현 설계 (재사용 구분 · 연결 구조 · 블록 · 데이터)

갱신: 2026-12-05. 근거: Lee 1차 구현 지시(2026-12-05 대화) — B01~B10을 1차 구현 기준으로 확정, 반복 논의 중단, 만들면서 보완. 이 문서는 PLAN.md의 논의 내용을 줄이거나 지우지 않는다. 승인은 PR의 Lee 승인으로만 기록한다.
JOBI 조사는 jobi-app 읽기 전용 점검 결과([직접 확인], 2026-12-05, 파일 경로는 jobi-app 기준).

## 1. 재사용 / 신규 구분
| 기능 | JOBI에 있는 것 | 판정 |
|---|---|---|
| 회원·로그인 | AuthContext(Supabase+Zalo), account_roles(seeker/employer만 허용), user_profiles | 패턴 재사용, 역할·프로필 표는 신규(역할 제약이 일자리 전용) |
| 신고·관리자 | reports, admin_audit_logs, ReportButton, src/components/admin | 구조 재사용(복사 후 분리), 대상 종류 확장 |
| 알림 | NotificationBell 패턴, job_alert_* | 알림 종 UI 패턴 재사용, 표는 신규(일자리 전용) |
| 이미지 | imageResize.ts, Storage 업로드 방식 | 재사용(복사), 버킷은 신규 |
| 대화 | message_threads/messages (공고+구직자 쌍에 묶임, 읽음은 불리언 2개) | **신규**(일반 대화 모델), UI 패턴만 참고 |
| 친구·차단·음성/영상 | 없음 | **신규** |
| 일자리 | korea_jobs·korea_jobs_public, KoreaJobs/Detail, 지원(applications), 공고 등록(PostJob) | 읽기·표시는 재사용(JOBI 데이터를 읽기 전용으로), 등록·지원은 2차에 JOBI 로직 이식 |
| 검색 | JOBI 검색은 베트남 행정구역·공고 전용 | 신규(서비스 공통 색인), AI 통합 검색은 이후 |
| 번역·언어 | 없음(베트남어 고정, 일부 title_vi) | **신규**(국가·언어 독립 설정) |
| 생활·송금 | 없음 | 신규(송금은 실제 자금 없음) |
| 디자인 | 기존 한국 페이지 CSS(index.css 안), 토큰 :root, 마스코트 이미지, app-v3.html | 참고. **미니어처 동네 시안 원본은 어느 저장소에도 없음** |

## 2. 블록과 연결 구조
공통 블록(core): 회원·프로필 / 대화 / 알림 / 신고·관리 / 미디어 / 검색 색인 / 국가·언어 설정.
서비스 블록: jobs, living, plaza, finance. 서비스끼리는 서로의 표를 직접 읽지 않고 core를 거치거나 `kind:id` 참조(예 `job:123`)로만 잇는다. 서비스마다 라우트·화면 묶음·오류 경계를 따로 두어 한 서비스 오류가 다른 서비스 화면을 막지 않게 한다.
표 접두: `core_` `jobs_` `living_` `plaza_` `fin_`(이 저장소 전용 DB 전제, 4절).

## 3. 데이터 구조(1차)
- core_profiles: 회원 1명 1줄. 회원 정보(국가·표시 언어는 별도 칸), 광장 캐릭터(plaza_characters)·구직 프로필·사업자 프로필은 분리.
- core_threads(kind: dm/group/job/trade) · core_thread_members(last_read_at) · core_messages: 개인·그룹·채용·거래 대화를 한 구조로. 읽음은 구성원별.
- core_friends(요청·수락) · core_blocks: 친구 관리·차단.
- core_calls: 음성·영상 신호 기록(통화 자체는 4절 단계).
- plaza_characters(이름·나이·성별·사는 곳, 가입 정보와 별도) · 광장 접속자는 저장하지 않고 실시간 presence로만 · 자유 대화방 = core_threads(kind=group)+plaza_rooms.
- jobs: 1차는 JOBI의 공개 한국 일자리를 읽기 전용으로 표시. living_listings(숙소·중고·상점, kind 칸). fin_*: 1차는 화면·안내만, 자금 이동 코드 없음.
- 읽기는 공개 가능한 것만 공개, 쓰기는 본인만(RLS). 글·메시지는 삭제 대신 숨김.

## 4. 1차 개발 순서(대표 지시 2026-12-05 반영: 독립 진행 가능한 것부터)
1. 앱 뼈대·서비스별 라우트·언어/국가 설정(처음부터)·core 화면 — 완료(로컬 저장, `src/`).
2. 광장·대화·친구·차단·신고·1:1 통화 — 로컬 저장으로 작동 구현·검증 완료. DB 연결 뒤 어댑터 교체.
3. 일자리·생활 등록/목록, 내 정보, 관심, 알림, 통합 검색(기본) — 로컬 저장으로 구현.
4. DB 필요: 실제 회원·서버 저장·실시간·번역 서버·JOBI 한국 일자리 읽기·그룹 통화. 목록은 CHECKLIST.
음성·영상 통화는 순서를 뒤로 미루지 않고 조사(docs/RESEARCH-infra.md) 후 1:1은 이미 구현.

## 5. 업무 흐름(요약)
가입 → 프로필(국가·언어) → 서비스 진입(일자리/생활/광장/송금) → 각 서비스에서 항목 열람 → 대화 시작(core_threads, 종류는 서비스가 정함) → 신고·차단은 core 한 곳 → 알림은 core 한 곳. 서비스 연결은 `kind:id`와 대화 종류로만.

## 6. 결정 기록(2026-12-05 대표 지시)
1. DB·회원은 JOBI와 독립된 전용 Supabase 프로젝트를 쓴다(결정됨). 프로젝트 생성은 대표 조치 — CHECKLIST 하단.
2. 미니어처 디자인 원본이 없어도 중단하지 않는다. 이미지 자리는 `src/theme/designAssets.ts` + `public/design/`에 분리했고, 새 이미지는 만들지 않았다.
3. 기존 골격(feat/skeleton)은 JOBI DB·회원에 직접 묶여 있어 1차에서는 재사용하지 않고 새 앱을 만들었다(그 브랜치는 그대로 보존).
