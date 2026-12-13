// Claude 실행 실패 원인 한 줄(경고 표시용). 실행 기록(execution_file)의 마지막 결과 글만 쓰고,
// 비밀값처럼 보이는 문자열은 가리며, 워크플로 명령(::)으로 해석되지 않게 바꾼다. 실행: node claude-fail-reason.mjs <실행 기록 파일>
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const SECRET = [/sk-ant-[\w-]+/g, /\bgh[pousr]_\w+/g, /\bgithub_pat_\w+/g, /\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, /\b(?:Bearer|Basic)\s+\S+/gi, /\b[A-Za-z0-9+/_=-]{32,}/g]
export function failReason(log) {
  const list = Array.isArray(log) ? log : []
  const r = [...list].reverse().find((x) => x && x.type === 'result')
  if (!r) return '기록 없음'
  let msg = String(r.result ?? r.subtype ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ')
  for (const re of SECRET) msg = msg.replace(re, '[가림]')
  msg = msg.replace(/::/g, ': :').replace(/%/g, '%25').trim().slice(0, 300)
  return msg || String(r.subtype ?? '기록 없음')
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let log = []
  try { log = JSON.parse(readFileSync(process.argv[2], 'utf8')) } catch { log = [] }
  console.log(`::warning::Claude 실행 실패 원인: ${failReason(log)}`)
}
