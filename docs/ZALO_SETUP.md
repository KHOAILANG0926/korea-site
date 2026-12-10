# Zalo 로그인 연결 (KOREA-SITE 전용)

구조(JOBI와 동일): 브라우저 → Zalo 동의 화면 → `/zalo-callback` → `/api/zalo-token`(Vercel 함수) → Zalo 토큰 교환 → **베트남 IP 중계 서버**로 사용자 조회(Zalo가 베트남 밖 IP의 조회를 막음) → Supabase 가상 계정 생성 → 1회용 토큰으로 로그인.
JOBI의 Zalo 앱·키·DB·중계와 **섞지 않는다**(각각 따로).

## 준비된 것(코드·배포·Vercel `VITE_SUPABASE_URL`)
`api/zalo-token.js`, `/zalo-callback`, 로그인 버튼(항상 표시), `ops/zalo-relay/`(중계 서버 + 설치 스크립트), 배포 때 서버 함수 존재 점검.

## 대표님만 할 수 있는 설정
1. Zalo 앱 만들기 — https://developers.zalo.me/ → 앱 생성 → 「Đăng nhập với Zalo(Zalo Login)」 사용 설정, **Callback URL** = `https://korea-site-psi.vercel.app/zalo-callback`. 앱 ID·Secret Key 확보. (공개 로그인은 앱 공개 전환이 필요할 수 있음 — 미확인)
2. 베트남 IP 서버에서 한 줄 실행: `curl -fsSL https://raw.githubusercontent.com/KHOAILANG0926/korea-site/master/ops/zalo-relay/install.sh | bash` → 출력되는 `ZALO_RELAY_URL`·`ZALO_RELAY_KEY` 확보.
3. Vercel(korea-site 프로젝트) 환경변수 5개 — Settings → Environment Variables (Production·Preview):
   `VITE_ZALO_APP_ID`(공개), `ZALO_APP_SECRET`, `ZALO_RELAY_URL`, `ZALO_RELAY_KEY`, `SUPABASE_SERVICE_ROLE_KEY`(Supabase → Project Settings → API Keys, 서버 전용·절대 `VITE_` 이름 금지).
4. 값을 넣은 뒤 아무 커밋이나 master에 반영되면(또는 Vercel에서 재배포) 활성화된다.
