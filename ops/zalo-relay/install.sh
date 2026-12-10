#!/bin/bash
# KOREA-SITE 전용 Zalo 중계 서버 설치 — 베트남 IP 서버에 SSH로 접속해 이 파일 내용을 그대로 붙여 넣어 root로 실행한다(저장소가 비공개라 내려받기 없음, 파일 하나로 끝).
# 기존 JOBI 중계(zalo-relay, 8787, 103-xxx.sslip.io)와 겹치지 않는다: 서비스 이름·포트(8788)·환경 파일·키·Caddy 호스트(korea.<IP>.sslip.io)가 모두 따로이고,
# JOBI 쪽 파일·서비스·방화벽은 읽지도 바꾸지도 않는다. Caddy 설정은 검사(caddy validate)에 통과할 때만 반영하고, 실패하면 원래대로 되돌린다.
set -euo pipefail
SVC=korea-zalo-relay; DIR=/opt/$SVC; ENV_FILE=/etc/$SVC.env; PORT=8788; CF=/etc/caddy/Caddyfile
[ "$(id -u)" = 0 ] || { echo "root로 실행하세요"; exit 1; }
if [ ! -f "$ENV_FILE" ] && ss -ltn 2>/dev/null | grep -q ":$PORT "; then echo "포트 $PORT 가 이미 사용 중입니다. 중단합니다(JOBI에 영향 없음)."; exit 1; fi
mkdir -p "$DIR"
cat > "$DIR/zalo_relay.py" <<'PYEOF'
#!/usr/bin/env python3
"""Zalo 사용자 정보 조회 중계 서버 (베트남 IP 전용). JOBI crawler/zalo_relay.py를 그대로 복사해 KOREA-SITE 전용으로 따로 운영한다(키·포트·서비스 분리).

Zalo는 베트남 밖 IP에서 /me 호출 시 -501로 개인정보를 막는다.
Vercel 함수(미국)가 이 VPS(베트남)를 거쳐 graph.zalo.me/v2.0/me 를 호출한다.

- POST /zalo/me  body: {"access_token": "..."}  header: X-Relay-Key
- 표준 라이브러리만 사용 (추가 설치 없음)
- 환경변수: ZALO_RELAY_KEY (필수), ZALO_RELAY_PORT (KOREA-SITE 설치 스크립트는 8788)
"""
import hmac
import json
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = os.environ.get("ZALO_RELAY_KEY", "")
PORT = int(os.environ.get("ZALO_RELAY_PORT", "8788"))
# 이 컴퓨터 안(127.0.0.1)에서만 받는다. 바깥 연결은 Caddy(HTTPS)만 거쳐 들어온다.
HOST = os.environ.get("ZALO_RELAY_HOST", "127.0.0.1")
ZALO_ME = "https://graph.zalo.me/v2.0/me?fields=id,name,picture"


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, {"ok": True})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/zalo/me":
            return self._send(404, {"error": "not found"})
        if not KEY or not hmac.compare_digest(self.headers.get("X-Relay-Key", ""), KEY):
            return self._send(401, {"error": "unauthorized"})
        try:
            length = min(int(self.headers.get("Content-Length", "0")), 8192)
            token = json.loads(self.rfile.read(length) or b"{}").get("access_token", "")
        except (ValueError, json.JSONDecodeError):
            return self._send(400, {"error": "bad request"})
        if not token:
            return self._send(400, {"error": "missing access_token"})
        req = urllib.request.Request(ZALO_ME, headers={"access_token": token})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return self._send(200, json.loads(r.read()))
        except urllib.error.HTTPError as e:
            return self._send(502, {"error": "zalo http error", "status": e.code})
        except Exception as e:  # noqa: BLE001
            return self._send(502, {"error": "zalo request failed", "detail": str(e)})

    def log_message(self, fmt, *args):  # 토큰이 로그에 남지 않도록 경로/상태만 기록
        print("%s %s" % (self.address_string(), fmt % args), flush=True)


if __name__ == "__main__":
    if not KEY:
        raise SystemExit("ZALO_RELAY_KEY 환경변수가 필요합니다.")
    print(f"zalo relay listening on {HOST}:{PORT}", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
PYEOF
[ -f "$ENV_FILE" ] || { printf 'ZALO_RELAY_KEY=%s\nZALO_RELAY_PORT=%s\nZALO_RELAY_HOST=127.0.0.1\n' "$(openssl rand -hex 32)" "$PORT" > "$ENV_FILE"; chmod 600 "$ENV_FILE"; }
cat > /etc/systemd/system/$SVC.service <<UNIT
[Unit]
Description=KOREA-SITE Zalo user-info relay (Vietnam IP, localhost only)
After=network-online.target
[Service]
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/python3 $DIR/zalo_relay.py
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable --now $SVC; sleep 1
curl -fsS "http://127.0.0.1:$PORT/health" && echo
IP="$(curl -fsS https://api.ipify.org)"; HOST="korea.$(echo "$IP" | tr . -).sslip.io"
command -v caddy >/dev/null 2>&1 || { echo "!! Caddy가 없습니다. HTTPS 없이는 Zalo 로그인이 꺼집니다(코드가 http 중계를 거절)."; exit 1; }
if ! grep -q "korea-zalo-relay" "$CF"; then
  cp "$CF" "$CF.bak.korea"
  printf '\n# korea-zalo-relay (KOREA-SITE 전용, 기존 호스트와 별개)\n%s {\n  handle /zalo/me {\n    reverse_proxy 127.0.0.1:%s\n  }\n  handle {\n    respond 404\n  }\n}\n' "$HOST" "$PORT" >> "$CF"
  if caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1 && systemctl reload caddy; then echo "Caddy 반영 완료"
  else cp "$CF.bak.korea" "$CF"; systemctl reload caddy || true; echo "!! Caddy 설정 검사 실패 — 원래대로 되돌렸습니다(기존 서비스 영향 없음)."; exit 1; fi
fi
echo; echo "=== Vercel(korea-site 프로젝트)에 넣을 값 ==="
echo "ZALO_RELAY_URL=https://$HOST/zalo/me"; grep ZALO_RELAY_KEY "$ENV_FILE"
