#!/bin/bash
# KOREA-SITE 전용 Zalo 중계 서버 설치 — 베트남 IP를 가진 서버(VPS)에서 root로 1회 실행.
#   curl -fsSL https://raw.githubusercontent.com/KHOAILANG0926/korea-site/master/ops/zalo-relay/install.sh | bash
# (저장소가 비공개면 이 폴더의 두 파일을 서버로 복사한 뒤 `bash install.sh`)
# JOBI 중계와 키·포트·서비스 이름이 다르다(서로 영향 없음). 끝나면 Vercel에 넣을 값 2개를 출력한다.
set -euo pipefail
DIR=/opt/korea-zalo-relay; ENV_FILE=/etc/korea-zalo-relay.env; PORT=8788
mkdir -p "$DIR"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [ -f "$SRC/zalo_relay.py" ]; then cp "$SRC/zalo_relay.py" "$DIR/zalo_relay.py"
else curl -fsSL https://raw.githubusercontent.com/KHOAILANG0926/korea-site/master/ops/zalo-relay/zalo_relay.py -o "$DIR/zalo_relay.py"; fi
if [ ! -f "$ENV_FILE" ]; then printf 'ZALO_RELAY_KEY=%s\nZALO_RELAY_PORT=%s\n' "$(openssl rand -hex 32)" "$PORT" > "$ENV_FILE"; chmod 600 "$ENV_FILE"; fi
cat > /etc/systemd/system/korea-zalo-relay.service <<UNIT
[Unit]
Description=KOREA-SITE Zalo user-info relay (Vietnam IP)
After=network-online.target
[Service]
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/python3 $DIR/zalo_relay.py
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable --now korea-zalo-relay; sleep 1
curl -fsS "http://127.0.0.1:$PORT/health" && echo
# HTTPS: 8788은 공인망에 열지 않는다. Caddy가 443으로 받아 localhost:8788로만 넘긴다(JOBI와 같은 방식, sslip.io 이름 사용).
IP="$(curl -fsS https://api.ipify.org)"; HOST="$(echo "$IP" | tr . -).sslip.io"
if command -v caddy >/dev/null 2>&1; then
  grep -q "korea-zalo-relay" /etc/caddy/Caddyfile 2>/dev/null || printf '\n# korea-zalo-relay\n%s:443 {\n  handle /zalo/me {\n    reverse_proxy localhost:%s\n  }\n}\n' "$HOST" "$PORT" >> /etc/caddy/Caddyfile
  systemctl reload caddy
else
  echo "!! Caddy가 없습니다. HTTPS 없이는 Zalo 로그인이 꺼집니다(코드가 http 중계를 거절). 'apt install caddy' 후 이 스크립트를 다시 실행하세요."
fi
echo; echo "=== Vercel(korea-site 프로젝트)에 넣을 값 ==="
echo "ZALO_RELAY_URL=https://$HOST/zalo/me"; grep ZALO_RELAY_KEY "$ENV_FILE"
