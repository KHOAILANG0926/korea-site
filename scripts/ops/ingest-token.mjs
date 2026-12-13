// 수집 열쇠(INGEST_TOKEN) 값을 만든다 — 한 곳. 배포 열쇠(VERCEL_TOKEN)로 고정 글자를 서명(HMAC-SHA256)한 값이라
// 같은 저장소의 워크플로는 언제든 같은 값을 다시 만들 수 있고(Vercel이 Sensitive 변수 값을 돌려주지 않아도 됨), 값에서 배포 열쇠를 되찾을 수는 없다.
// 쓰는 곳: ingest-setup.yml(Vercel 운영 변수에 넣음)·ingest-send.yml(보낼 때 씀). 값은 표준출력으로만 내보내고 로그에 찍지 않는다.
// 배포 열쇠를 바꾸면 값도 바뀐다 → ingest-setup을 다시 실행하고 재배포한다.
import { createHmac } from 'node:crypto'
import { pathToFileURL } from 'node:url'

export const LABEL = 'korea-site:INGEST_TOKEN:v1'
export function ingestToken(secret) {
  if (!secret || String(secret).length < 16) throw new Error('배포 열쇠 없음')
  return createHmac('sha256', String(secret)).update(LABEL).digest('hex')
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.stdout.write(ingestToken(process.env.VERCEL_TOKEN)) } catch (e) { console.error(e.message); process.exit(1) }
}
