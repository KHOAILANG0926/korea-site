# Zalo 로그인 연결 (KOREA-SITE 전용)

구조(JOBI와 동일): 브라우저 → Zalo 동의 화면 → `/zalo-callback` → `/api/zalo-token`(Vercel 함수) → Zalo 토큰 교환 → **베트남 IP 중계 서버**로 사용자 조회(Zalo가 베트남 밖 IP의 조회를 막음) → Supabase 가상 계정 생성 → 1회용 토큰으로 로그인.
JOBI의 Zalo 앱·키·DB·중계와 **섞지 않는다**(각각 따로).

## 준비된 것(코드·배포·Vercel `VITE_SUPABASE_URL`)
`api/zalo-token.js`, `/zalo-callback`, 로그인 버튼(항상 표시), `ops/zalo-relay/`(중계 서버 + 설치 스크립트), 배포 때 서버 함수 존재 점검.

## JOBI 중계와의 충돌 점검(설계)
- JOBI 중계 = 서비스 `zalo-relay`, 포트 8787, Caddy 호스트 `103-221-223-71.sslip.io`(그 호스트 전체가 8787로 감). 같은 호스트 이름을 또 쓰면 Caddy 설정이 중복돼 JOBI까지 깨질 수 있으므로 **KOREA-SITE는 `korea.<IP>.sslip.io`(별도 호스트·별도 인증서)** 를 쓴다.
- KOREA-SITE 중계 = 서비스 `korea-zalo-relay`, 포트 8788, `/etc/korea-zalo-relay.env`(키 따로), **127.0.0.1에서만 수신**(바깥은 Caddy HTTPS만 통과, 경로 `/zalo/me`만 허용·나머지 404). JOBI 파일·서비스·방화벽은 읽지도 바꾸지도 않는다.
- Caddy 설정은 백업 → 추가 → `caddy validate` 통과 시에만 reload, 실패하면 원복. 포트 8788이 이미 쓰이면 중단.
- 배포 방식: JOBI는 VPS에 저장소 전용 self-hosted 실행기를 붙여 쓴다(jobi-app 저장소에만 연결). KOREA-SITE가 같은 방식을 쓰려면 실행기를 새로 붙여야 해서(자동화 추가) 쓰지 않는다. 저장소가 **비공개**라 `curl raw.githubusercontent.com`도 불가 → 설치 스크립트는 **파일 하나(중계 코드 내장)** 를 SSH에 붙여 넣는 1회 작업. 중계는 한 번 설치하면 갱신할 일이 거의 없다.

## 개발자(저)가 처리하는 것 / 대표님만 할 수 있는 것
| 항목 | 담당 |
|---|---|
| 코드·`/api/zalo-token`·콜백·버튼·배포 시 함수 점검·중계 설치 스크립트·문서 | 개발자 — 완료 |
| Vercel `VITE_SUPABASE_URL` | 개발자 — 완료(등록됨) |
| Zalo 앱 생성·Callback URL·App ID/Secret | **대표**(Zalo 계정 소유) |
| 베트남 IP 서버에서 설치 스크립트 실행(SSH) | **대표**(서버 접속 권한; 저는 접속 수단 없음) |
| Vercel 환경변수 5개 입력 | **대표**(비밀값; `SUPABASE_SERVICE_ROLE_KEY`는 제 토큰에 읽기 권한 없음) |
| 값 입력 뒤 재배포·실제 로그인 시험·결과 확인 | 개발자 |

## 대표님 설정 순서

1. Zalo 앱 만들기 — https://developers.zalo.me/ → 앱 생성 → 「Đăng nhập với Zalo(Zalo Login)」 사용 설정, **Callback URL** = `https://korea-site-psi.vercel.app/zalo-callback`. 앱 ID·Secret Key 확보. (공개 로그인은 앱 공개 전환이 필요할 수 있음 — 미확인)
2. 베트남 IP 서버(JOBI 서버 가능)에 SSH 접속 후 `ops/zalo-relay/install.sh` 파일 내용을 통째로 붙여 넣어 root로 실행 → 출력되는 `ZALO_RELAY_URL`·`ZALO_RELAY_KEY` 확보.
3. Vercel(korea-site 프로젝트) 환경변수 5개 — Settings → Environment Variables (Production·Preview):
   `VITE_ZALO_APP_ID`(공개), `ZALO_APP_SECRET`, `ZALO_RELAY_URL`, `ZALO_RELAY_KEY`, `SUPABASE_SERVICE_ROLE_KEY`(Supabase → Project Settings → API Keys, 서버 전용·절대 `VITE_` 이름 금지).
4. 값을 넣은 뒤 아무 커밋이나 master에 반영되면(또는 Vercel에서 재배포) 활성화된다.
