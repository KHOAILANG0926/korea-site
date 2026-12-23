// 보내는 곳 확인(열쇠를 나눠 갖지 않음): GitHub Actions가 실행마다 서명해 주는 신분증(OIDC, RS256)을 GitHub 공개 키로 대조한다.
// 허용은 아래 한 줄뿐 — jobi-app 저장소 master의 한국 Facebook 수집 워크플로, 보낼 수 있는 출처는 facebook 새 글 등록만(번호 확인·위치 다시 찾기·마감 처리는 안 됨).
import { createPublicKey, verify } from 'node:crypto'

const ISSUER = 'https://token.actions.githubusercontent.com'
export const AUDIENCE = 'korea-site-ingest'
export const SENDER = { repository: 'khoailang0926/jobi-app', ref: 'refs/heads/master', workflow: 'khoailang0926/jobi-app/.github/workflows/korea-fb-research.yml@refs/heads/master', source: 'facebook' }
const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))
const low = (v) => String(v ?? '').toLowerCase()

/** 맞으면 허용된 출처 이름, 아니면 ''. 형식 오류·서명 틀림·시간 지남·다른 저장소/가지/워크플로는 모두 ''. */
export async function senderSource(token, now = Date.now()) {
  try {
    const bits = String(token).split('.'); if (bits.length !== 3) return ''
    const head = part(bits[0]); const c = part(bits[1]); const s = now / 1000
    if (head.alg !== 'RS256' || !head.kid) return ''
    if (c.iss !== ISSUER || c.aud !== AUDIENCE || !(c.exp > s) || !(c.nbf <= s + 60)) return ''
    if (low(c.repository) !== SENDER.repository || c.ref !== SENDER.ref || low(c.job_workflow_ref) !== SENDER.workflow) return ''
    const r = await fetch(`${ISSUER}/.well-known/jwks`); if (!r.ok) return ''
    const jwk = (await r.json()).keys?.find((k) => k.kid === head.kid && k.kty === 'RSA'); if (!jwk) return ''
    return verify('RSA-SHA256', Buffer.from(`${bits[0]}.${bits[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(bits[2], 'base64url')) ? SENDER.source : ''
  } catch { return '' }
}
