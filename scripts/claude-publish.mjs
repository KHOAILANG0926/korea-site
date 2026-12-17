#!/usr/bin/env node
// JOBI scripts/ci/claude-publish.mjs를 옮긴 것(pr 모드만 — Codex·이슈 답·검토관·보호 변경·이미지 모드는 korea-site에 없어 뺌).
// 방법(S4 3차, JOBI 확정): Claude는 파일만 고친다. 토큰을 쓰는 커밋·push·PR은 이 '게시 단계'가 한다 — Claude가 돌던 잡에는 쓰기 토큰·id-token이 없다.
//   - 실행하지 않는다: 초안 글·patch 속 명령·경로를 실행하지 않는다(patch는 git apply로 파일 내용만 반영, 훅·필터 끔).
//   - 허용 목록: 글은 길이·@언급·표시 위조·비밀값 검사, patch는 금지 경로(검사·승인·작업 그룹 장치·워크플로·migration·Claude 설정)·링크·하위 저장소·크기·바이너리 제한,
//     Claude 잡이 상자에서 검사한 트리와 같은 트리인지(write-tree) 대조.
//   - 토큰: 검증을 모두 통과한 뒤에만 claude[bot] 앱 토큰을 받고(claude-code-action과 같은 OIDC 교환) 끝나면 폐기한다.
// 기준(master) 사본으로만 실행한다(claude-task.yml 게시 잡은 PR 코드를 체크아웃·실행하지 않음).
// 사용: node claude-publish.mjs pr --repo o/r --out <초안 폴더> --head-sha <기준 커밋> --head-ref <새 브랜치> --workdir <기준 사본> [--draft] [--issue N] [--dry-run]
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const LIMITS = { text: 6000, issueTitle: 120, patchBytes: 400_000, patchFiles: 60, message: 200 }
// claude[bot]의 실제 계정 번호 209825114(댓글 작성자 id로 확인). 액션 기본값 41898282는 github-actions[bot] 번호라, 그 메일로 만든 커밋은
// GitHub이 github-actions[bot] 커밋으로 연결해 check-pr-ready의 봇 커밋 판정(claude[bot])이 늘 실패했다(독립 검토 3차 지적 8).
export const BOT = { name: 'claude[bot]', email: '209825114+claude[bot]@users.noreply.github.com' }

// Claude가 고치면 안 되는 곳: 승인·작업 그룹·게시·상자 장치, 워크플로, Claude 설정, 규정 문서, DB migration(운영 DB 열쇠로 실행됨), 환경 파일, git 동작을 바꾸는 파일.
export const FORBIDDEN_FILES = /^scripts\/(approval-gate|work-group|claude-publish|claude-collect|sandbox-run|deploy-success-pickup|ask-permission)[.\w-]*$/
// 빌드·설치가 코드를 실행하는 곳(설정 파일·패키지 관리자 파일·루트의 점 파일). 이름을 하나씩 늘리지 않고 모양으로 막는다 —
// 어느 폴더의 *.config.*·*rc*(.postcssrc 등)·package.json·lock 파일·.npmrc·.pnpmfile·.yarn*·bun*, 그리고 루트 점 파일 전부, 루트의 설정·스크립트 파일(.json·.yml·.toml·.js·.ts·.lock·.sh — npm-shrinkwrap.json·vercel.ts 같은 이름 목록의 빈틈을 모양으로 막음). 대소문자 무시.
export const BUILD_ENTRY = /(^|\/)([\w.-]*\.config\.[\w.]+|\.?[\w-]*rc(\.[\w.]+)?|package(-lock)?\.json|npm-shrinkwrap\.json|pnpm-[\w.-]+|yarn\.lock|bun\.lockb?|\.pnpmfile\.[cm]?js|\.yarn(rc.*)?|\.npmrc)$|^\.[^/]+$|^[^/]+\.(json|ya?ml|toml|[cm]?[jt]s|lock|lockb|sh)$/i
export function forbiddenPath(path) {
  return /^\.github\//.test(path) || FORBIDDEN_FILES.test(path) || /^supabase\/migrations\//.test(path) || /^docs\/decisions\//.test(path) || /^\.claude(\/|$)/.test(path)
    || /(^|\/)(CLAUDE|AGENTS)\.md$/.test(path) || /(^|\/)\.env(\.|$)/.test(path) || /(^|\/)\.mcp\.json$/.test(path) || /^vercel\.json$/.test(path) || BUILD_ENTRY.test(path)
    || /(^|\/)\.git(attributes|modules|ignore)?$/.test(path) || /^\.husky(\/|$)/.test(path) || /(^|\/)(\.ripgreprc|\.claude\.json|CLAUDE\.local\.md)$/.test(path) || /(^|\/)\.git\//.test(path) || path.startsWith('.claude-out')
    || path.startsWith('/') || path.split('/').includes('..')
}

// 비밀값 모양(토큰 접두어·JWT·DB 주소·개인 키) + 게시 단계가 아는 실제 값(KNOWN_SECRETS, 줄마다 하나 — 값 자체는 출력하지 않음)
const SECRET_SHAPES = [
  /sk-ant-[A-Za-z0-9_-]{10,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /\bsb_(secret|publishable)_[A-Za-z0-9_-]{10,}/,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, /postgres(ql)?:\/\/[^\s:@]+:[^\s@]+@/i, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /AKIA[0-9A-Z]{16}/, /AIza[0-9A-Za-z_-]{30,}/, /x-access-token:[^\s@]+@/i, /AUTHORIZATION:\s*(basic|bearer)\s+\S{16,}/i,
]
export function secretFinding(text, known = []) {
  const s = String(text)
  for (const re of SECRET_SHAPES) if (re.test(s)) return `비밀값 모양(${re.source.slice(0, 24)}…)`
  for (const k of known) {
    if (!k || k.length < 12) continue
    if (s.includes(k)) return '알려진 비밀값과 같은 글자'
    // 흔한 바꿔 쓰기(base64·hex·뒤집기)도 대조 — base64는 시작 위치 3가지(앞에 0~2글자 붙은 경우)의 가운데 부분
    if (s.includes(Buffer.from(k).toString('hex')) || s.includes([...k].reverse().join(''))) return '알려진 비밀값을 바꿔 쓴 글자'
    for (let pad = 0; pad < 3; pad++) {
      const b = Buffer.from('x'.repeat(pad) + k).toString('base64').slice(4, -4)
      if (b.length >= 12 && (s.includes(b) || s.includes(b.replace(/\+/g, '-').replace(/\//g, '_')))) return '알려진 비밀값을 base64로 바꿔 쓴 글자'
    }
  }
  return ''
}

// @언급 검사 하나(독립 검토 6회 지적 3 — 봇 5개 이름만 막으면 다른 계정·팀 알림을 남발할 수 있음): 봇 이름·@계정 모양은 어디에 있든 금지.
const BOT_MENTION = /@(codex|claude|copilot|github-actions|chatgpt-codex-connector)\b/i
export function mentionFinding(t) {
  const s = String(t ?? '')
  if (BOT_MENTION.test(s)) return '자동 작업 봇 @언급'
  // 7회 지적 3: HTML 글자 참조(&#64; 등)로 쓴 @도 거절
  if (/&#0*64;|&#x0*40;|&commat;/i.test(s)) return '@를 글자 참조로 쓴 표기(&#64; 등)'
  // 8회 지적 5: 코드 칸을 직접 가려내면 GitHub 화면 규칙(~~~ 안의 ```, 인용·목록 안 코드 상자)과 어긋나 우회된다 → 코드 칸 안이든 밖이든 @계정 모양이면 거절(닫힌 실패).
  //   메일 주소(@ 앞이 영문·숫자)는 언급이 아님. 코드 속 @types·데코레이터도 거절되므로 초안에는 '@'를 쓰지 않는다(지시문에 있음).
  const m = s.match(/(?<![A-Za-z0-9])@[A-Za-z0-9][A-Za-z0-9-]*/)
  return m ? `@계정 모양 ${m[0]}` : ''
}

// 초안 글의 HTML 주석은 거절하지 않고 지운 뒤 검사·게시한다(12회 지적 — PR 양식·코드 예시의 안내 주석 때문에 PR·답·검토가 멈추지 않게, 숨은 표시도 남지 않음).
//   PR 설명·이슈 본문은 전체, 답·검토 글은 첫 줄(정해진 표시)을 빼고. 닫히지 않은 '<!--'는 남아 markerFinding이 거절한다.
export const stripComments = (t) => String(t ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n').trim()
export function cleanDraft(mode, t) {
  if (t === null || t === undefined) return t
  return stripComments(t)
}

// 표시 위조 검사: Claude 초안에는 HTML 주석 '<!--'(승인 요청·판정 표시 등 모든 표시)을 쓸 수 없다.
export function markerFinding(t) {
  const s = String(t ?? '')
  if (/<!--/.test(s)) return '표시 위조 방지: HTML 주석(<!--)을 쓸 수 없음'
  return ''
}

// patch 요약(git apply --numstat --summary -z 출력 + 사람이 읽는 --summary 줄)을 검사. 바이너리는 받지 않는다.
/** `git apply --numstat -z` 출력에서 바뀐 파일 경로들. -z 형식: "추가\t삭제\t경로\0", 이름 바꿈은 "추가\t삭제\t\0옛경로\0새경로\0". */
export function numstatFiles(numstat) {
  const parts = String(numstat).split('\0'), files = []
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i].match(/^(\d+|-)\t(\d+|-)\t(.*)$/s)
    if (!m) continue
    if (m[3]) files.push(m[3])
    else { files.push(parts[i + 1] ?? '', parts[i + 2] ?? ''); i += 2 }
  }
  return files
}
/** 인계·작업 기록 문서(HANDOFF.md·WORK_LOG.md)만 바꾼 결과 — 실제 변경이 없다는 뜻이라 큐가 시작한 이슈 작업은 PR을 만들지 않는다. */
export const LOG_ONLY_FILES = new Set(['HANDOFF.md', 'WORK_LOG.md'])
export function logOnlyChange(numstat) {
  const files = numstatFiles(numstat)
  return files.length > 0 && files.every((f) => LOG_ONLY_FILES.has(f))
}

export function checkPatchSummary({ numstat, summary, bytes, patchText, known = [] }) {
  if (bytes > LIMITS.patchBytes) return `patch가 너무 큼(${bytes}바이트)`
  const files = numstatFiles(numstat)
  if (files.length > LIMITS.patchFiles) return `바꾼 파일이 너무 많음(${files.length}개)`
  for (const f of files) if (forbiddenPath(f)) return `고치면 안 되는 경로: ${f}`
  for (const line of summary.split('\n')) {
    if (/mode 1(2|6)0000/.test(line)) return `링크·하위 저장소는 넣을 수 없음: ${line.trim()}`
    if (/\brename\b|\bcopy\b/.test(line) && [...line.matchAll(/\S+/g)].some((m) => forbiddenPath(m[0].replace(/[{}]/g, '')))) return `금지 경로로/에서 이름 바꿈: ${line.trim()}`
  }
  if (/^GIT binary patch$/m.test(String(patchText))) return '바이너리 파일 변경은 받지 않음(내용 검사 불가)'
  const added = String(patchText).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n')
  const sec = secretFinding(added, known)
  return sec ? `patch에 비밀값 의심: ${sec}` : ''
}

export function checkPrText(title, body, known = []) {
  const t = String(title ?? '').trim(), b = String(body ?? '').trim()
  if (!t || t.length > LIMITS.issueTitle || /[\r\n]/.test(t)) return 'PR 제목은 한 줄 120자 이내'
  if (!b || b.length > LIMITS.text) return 'PR 설명 길이 오류'
  if (mentionFinding(t + '\n' + b)) return `PR 제목·설명에 @언급 금지: ${mentionFinding(t + '\n' + b)}`
  if (markerFinding(t + '\n' + b)) return `PR 제목·설명: ${markerFinding(t + '\n' + b)}`
  const sec = secretFinding(t + '\n' + b, known)
  return sec ? `PR 제목·설명에 비밀값 의심: ${sec}` : ''
}

export function checkMessage(msg) {
  const m = String(msg ?? '').trim()
  if (!m || m.length > LIMITS.message || /[\r\n]/.test(m)) return '커밋 메시지는 한 줄 200자 이내'
  if (mentionFinding(m) || secretFinding(m)) return '커밋 메시지에 @언급·비밀값 금지'
  return ''
}

// ── 아래는 실제 실행(게시 잡) ─────────────────────────────────────────────
const gitRaw = (cwd, args, opts = {}) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.autocrlf=false', ...args],
  { cwd, encoding: opts.encoding ?? 'utf8', input: opts.input, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }, maxBuffer: 64 << 20, stdio: ['pipe', 'pipe', 'pipe'] })
// 오류 글에 명령 줄(인증 줄 포함)이 찍히지 않게 — 실패하면 명령 이름과 git의 짧은 이유만
const git = (cwd, args, opts) => {
  try { return gitRaw(cwd, args, opts) } catch (e) {
    const why = String(e.stderr ?? '').split('\n').filter((l) => l && !/AUTHORIZATION|extraheader/i.test(l)).slice(0, 3).join(' / ')
    throw new Error(`git ${args.find((x) => !x.startsWith('-c') && !x.includes('=')) ?? ''} 실패: ${why}`)
  }
}

function readDraft(out, name) {
  const p = join(out, name)
  if (!existsSync(p)) return null
  if (!lstatSync(p).isFile()) throw new Error(`${name}: 일반 파일이 아님`)
  return readFileSync(p, 'utf8')
}

// claude[bot]으로 커밋하고 그 브랜치로 push. 토큰은 명령 줄 설정으로만 쓰고 .git/config에 남기지 않는다.
// 브랜치가 그새 바뀌었으면(빨리 감기 아님) push가 거절된다(새 브랜치는 그냥 만들어짐).
function commitAndPush(a, token, message) {
  git(a.workdir, ['-c', `user.name=${BOT.name}`, '-c', `user.email=${BOT.email}`, 'commit', '-q', '--no-verify', '-m', String(message).trim()])
  const auth = Buffer.from(`x-access-token:${token}`).toString('base64')
  git(a.workdir, ['-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${auth}`, 'push', '-q', `https://github.com/${a.repo}.git`, `HEAD:refs/heads/${a.headRef}`])
  const sha = git(a.workdir, ['rev-parse', 'HEAD']).trim()
  console.log(`커밋 올림: ${sha.slice(0, 7)}`)
  return sha
}

export async function appToken() {
  const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, req = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN
  if (!url || !req) throw new Error('OIDC 발급 정보 없음(id-token: write 필요)')
  const oidc = await (await fetch(`${url}&audience=claude-code-github-action`, { headers: { Authorization: `Bearer ${req}` } })).json()
  if (!oidc.value) throw new Error('OIDC 토큰 받기 실패')
  const r = await fetch('https://api.anthropic.com/api/github/github-app-token-exchange', { method: 'POST', headers: { Authorization: `Bearer ${oidc.value}` } })
  const j = await r.json().catch(() => ({}))
  const tok = j.token || j.app_token
  if (!r.ok || !tok) throw new Error(`앱 토큰 교환 실패(${r.status}) ${j.message ?? j.error?.message ?? ''}`.trim())
  console.log(`::add-mask::${tok}`)
  return tok
}

async function gh(token, method, path, body) {
  const r = await fetch(`https://api.github.com/${path}`, { method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${(await r.text()).slice(0, 200)}`)
  return r.status === 204 ? null : r.json()
}

/** 큐 PR의 `작업 항목: 키` 보고 줄을 큐가 실제로 고른 항목 키로 맞춘다(Claude가 쓴 줄은 믿지 않고 덮어씀) — 병합 때 그 항목만 완료로 기록된다. */
export function withItemLine(text, key) {
  const body = String(text).split('\n').filter((l) => !/^\s*(?:[-*]\s+)?작업 항목[:：]/.test(l)).join('\n').trimEnd()
  return /^[0-9a-f]{8}$/.test(String(key ?? '')) ? `${body}\n\n- 작업 항목: ${key}` : body
}
/** 독립 검증 지적 수정은 원래 PR 브랜치에 이어서 커밋한다: 대상 PR이 열려 있고 같은 저장소의 claude/ 브랜치이며, 검사한 커밋이 지금 PR 끝(head)과 같을 때만(경합·다른 브랜치 방지). */
export function fixTargetProblem(pr, a) {
  if (!pr || pr.state !== 'open') return '대상 PR이 열려 있지 않음'
  if (pr.head?.repo?.full_name !== a.repo) return '같은 저장소의 PR이 아님'
  if (!/^claude\//.test(pr.head?.ref ?? '') || pr.head.ref !== a.headRef) return '대상 브랜치가 claude/ 브랜치가 아니거나 --head-ref와 다름'
  if (pr.head.sha !== a.headSha) return 'PR이 검사한 커밋 이후 바뀜(다음 실행에서 다시)'
  return ''
}

/** PR 만들기 요청 본문 — Draft 여부는 --draft 표시만으로 정한다(S5 이슈 지시만 Draft, #808). */
export function prRequest(a, title, text) {
  return { title: String(title ?? '').split('\n')[0].trim(), head: a.headRef, base: 'master', body: text, draft: a.draft === true }
}

/** 큐(task-pickup)가 시작한 이슈 작업이 PR 없이 끝났을 때 그 이슈에 남기는 고정 안내(모델 출력은 담지 않는다 — Lee 2026-11-27).
 *  이 안내가 없으면 이슈가 `ai-task-running`으로 영구히 남아 결과 없이 큐에서 사라진다(#894·#633: 이미 해결돼 '바꾼 파일 없음'이었는데 아무 기록이 없었음). */
export function noPrIssueComment(a, reason, env = process.env) {
  if (!/^\d+$/.test(String(a?.issue ?? ''))) return null
  const run = env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID ? ` 실행: ${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : ''
  const why = reason === 'unchanged'
    ? '바꾼 파일이 없어 PR을 만들지 않았습니다. 지시가 이미 반영됐거나 지시만으로는 고칠 것이 없다는 뜻입니다.'
    : reason === 'log-only'
    ? '인계·작업 기록 문서(HANDOFF.md·WORK_LOG.md)만 바꾼 결과라 PR을 만들지 않았습니다. 실제 코드·설정·규정 변경이 없다는 뜻이며, 이미 끝난 일이거나 대표·검사·외부 대기라 지금 할 일이 없는 경우입니다.'
    : 'Claude의 수정이 상자 검사(타입·시험)를 통과하지 못해 PR을 만들지 않았습니다.'
  return { number: Number(a.issue), body: `<!-- claude-task-result -->\nClaude 작업 결과: ${why} 코드를 확인해 이미 해결됐으면 이슈를 닫고, 아니면 지시를 구체화한 뒤 \`ai-task-running\` 라벨을 지우세요(다시 집힙니다).${run}` }
}

export function parseArgs(argv) {
  const [mode, ...rest] = argv
  const a = { mode, dryRun: false }
  for (let i = 0; i < rest.length; i++) {
    const k = rest[i]
    if (k === '--dry-run') a.dryRun = true
    else if (k === '--draft') a.draft = true
    else a[k.replace(/^--/, '').replace(/-(.)/g, (_, c) => c.toUpperCase())] = rest[++i]
  }
  return a
}

/** 작업 큐 기록(게시 코드가 PR을 만든 직후 직접 쓰는 고정 형식 댓글 — 모델 출력은 담지 않는다). 승인 게이트는 이 기록만 보고 큐 작업의 이슈·항목·일반 작업 여부를 안다
 *  (PR 본문의 연결 줄은 모델이 쓰므로 쓰지 않는다). 다른 게시 글은 HTML 주석을 쓸 수 없어(markerFinding) 이 표시를 흉내 낼 수 없다. */
export const QUEUE_MARKER = '<!-- queue-task -->'
export function queueRecord(a) {
  if (!/^\d+$/.test(String(a.issue ?? ''))) return null
  const item = /^[0-9a-f]{8}$/.test(String(a.item ?? '')) ? a.item : '-'
  return `${QUEUE_MARKER}\nissue: ${a.issue}\nitem: ${item}\nnormal: ${a.normal === 'true' ? 'true' : 'false'}\nbranch: ${a.headRef}\n\n작업 큐 기록(자동) — 큐가 집을 때 판정한 작업 종류입니다. 일반 작업(normal: true)만 필수 검사 통과 뒤 자동으로 Ready가 됩니다.`
}

export const REVIEW_MARKER = '<!-- claude-fallback-review -->'
/** 독립 검증 결과 글 형식(승인 게이트가 같은 형식을 읽는다): 1줄 표시, 2줄 `sha: 검증한 커밋`, 3줄 `findings: 수`, 4줄 `requirements: met|unmet|unknown`,
 *  5줄 `requirements-read: 확인 번호`. 확인 번호(reqCode)는 요구사항 파일 안에만 있다 — 요구사항을 읽지 않은 검증관은 `met`을 낼 수 없다(unmet·unknown은 번호 없이도 게시: 통과가 아니므로). */
export function checkReviewText(text, headSha, known = [], reqCode = '') {
  const t = String(text ?? '').replace(/\r\n/g, '\n').trim(); const lines = t.split('\n')
  if (!t) return '글이 비어 있음'
  if (t.length > LIMITS.text) return `글이 너무 김(${t.length}자)`
  if (lines[0].trim() !== REVIEW_MARKER) return `첫 줄이 ${REVIEW_MARKER}가 아님`
  if (lines[1]?.trim() !== `sha: ${headSha}`) return '둘째 줄이 검증한 커밋(sha)과 다름'
  if (!/^findings: \d{1,3}$/.test(lines[2]?.trim() ?? '')) return '셋째 줄 findings 형식 아님'
  if (!/^requirements: (met|unmet|unknown)$/.test(lines[3]?.trim() ?? '')) return '넷째 줄 requirements: met|unmet|unknown 형식 아님'
  if (lines[3].trim() === 'requirements: met' && (!/^[0-9a-f]{12}$/.test(reqCode) || lines[4]?.trim() !== `requirements-read: ${reqCode}`)) return '요구사항을 읽은 확인 번호가 없거나 다름 — 요구사항 확인 없이 충족(met) 판정 불가'
  const men = mentionFinding(t); if (men) return `@언급 금지: ${men}`
  const mk = markerFinding(lines.slice(1).join('\n')); if (mk) return mk
  const sec = secretFinding(t, known); return sec ? `비밀값 의심: ${sec}` : ''
}

/** 요구사항 파일이 일부만 전달됐으면(잘림·전달 실패 — 검증 잡이 `--req-complete`로 알림) 충족(met) 판정을 미확인(unknown)으로 바꾼다. 검증관의 판단에 맡기지 않는다.
 *  값이 'true'가 아니면(옛 실행·누락 포함) 일부 전달로 본다. unknown은 승인 게이트에서 통과가 아니다. */
export function enforceComplete(text, complete) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').trim().split('\n')
  if (complete === 'true' || lines[3]?.trim() !== 'requirements: met') return lines.join('\n')
  lines[3] = 'requirements: unknown'; lines[4] = 'requirements-read: none'
  return `${lines.join('\n')}\n\n_자동 변경: 요구사항 파일이 일부만 전달돼(잘림·전달 실패) 충족 판정을 미확인으로 바꿈 — 통과 아님._`
}

async function publishReview(a, known) {
  if (!/^\d+$/.test(a.number ?? '')) throw new Error('--number 형식 오류')
  const text = readDraft(a.out, 'review.md')
  const e = text === null ? 'review.md 없음' : checkReviewText(text, a.headSha, known, a.reqCode ?? '')
  if (e) { console.log(`::error title=검증 결과 거절::${e}`); return { ok: false, problems: [e] } }
  const out = enforceComplete(text, a.reqComplete ?? '')
  if (a.dryRun) { console.log(`검증 통과(시험 실행 — 게시 안 함): review ${out.split('\n')[3]}`); return { ok: true, problems: [], dryRun: true } }
  const token = await appToken()
  try { await gh(token, 'POST', `repos/${a.repo}/issues/${a.number}/comments`, { body: out }); return { ok: true, problems: [] } }
  finally { await fetch('https://api.github.com/installation/token', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {}) }
}

export async function main(argv) {
  const a = parseArgs(argv)
  if (!['pr', 'review'].includes(a.mode)) throw new Error('모드는 pr|review')
  if (a.mode === 'review') {
    if (!/^[\w.-]+\/[\w.-]+$/.test(a.repo ?? '') || !/^[0-9a-f]{40}$/.test(a.headSha ?? '')) throw new Error('--repo·--head-sha 형식 오류')
    return publishReview(a, String(process.env.KNOWN_SECRETS ?? '').split('\n').map((x) => x.trim()).filter(Boolean))
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(a.repo ?? '')) throw new Error('--repo 형식 오류')
  if (!/^[0-9a-f]{40}$/.test(a.headSha ?? '')) throw new Error('--head-sha 형식 오류')
  const known = String(process.env.KNOWN_SECRETS ?? '').split('\n').map((s) => s.trim()).filter(Boolean)
  const text = cleanDraft('pr', readDraft(a.out, 'pr.md'))
  const problems = []
  const patch = readDraft(a.out, 'patch.diff') ?? ''
  // PR 설명은 PR을 만들 때(바꾼 파일이 있을 때)만 필요하다. 바꿀 것이 없다는 결과(지시문: '바꿀 코드가 없으면 파일을 바꾸지 않는다')는
  // 실패가 아니라 아래 '바꾼 파일 없음' 안내로 끝난다(2026-12-15 작업 큐가 #136을 집었다가 pr.md 없음으로 실패한 사례).
  if (text === null) { if (patch.trim()) problems.push('pr.md 없음') }
  else { const e = checkPrText((readDraft(a.out, 'pr-title.txt') ?? '').split('\n')[0], text, known); if (e) problems.push(e) }
  const meta = JSON.parse(readDraft(a.out, 'meta.json') ?? '{}')
  let logOnly = false
  if (patch.trim()) {
    if (!/^[0-9a-f]{40}$/.test(meta.tree ?? '')) problems.push('meta.tree 없음')
    const e = checkMessage(meta.message); if (e) problems.push(e)
    if (!['통과', '실패'].includes(meta.result)) problems.push('meta.result 형식 오류')
    // 특별한 브랜치(master·status·배포·데모)에는 Claude 커밋을 올리지 않는다
    if (!/^[\w./-]{1,200}$/.test(a.headRef ?? '') || /^(master|main|status|gh-pages|screens)$|^(demo|release)\//.test(a.headRef)) problems.push('--head-ref 형식 오류·올릴 수 없는 브랜치')
    const pf = join(mkdtempSync(join(tmpdir(), 'cp-')), 'p.diff'); writeFileSync(pf, patch)
    const numstat = git(a.workdir, ['apply', '--numstat', '-z', pf])
    const summary = git(a.workdir, ['apply', '--summary', pf])
    logOnly = /^\d+$/.test(String(a.issue ?? '')) && logOnlyChange(numstat)
    const e2 = checkPatchSummary({ numstat, summary, bytes: Buffer.byteLength(patch), patchText: patch, known }); if (e2) problems.push(e2)
    if (!problems.length) {
      if (git(a.workdir, ['rev-parse', 'HEAD']).trim() !== a.headSha) problems.push('PR 사본이 검사한 커밋이 아님')
      else {
        git(a.workdir, ['apply', '--index', '--whitespace=nowarn', pf])
        const tree = git(a.workdir, ['write-tree']).trim()
        if (tree !== meta.tree) problems.push('반영한 트리가 Claude 잡이 검사한 트리와 다름')
      }
    }
  }
  if (problems.length) { for (const p of problems) console.log(`::error title=Claude 결과 거절::${p}`); return { ok: false, problems } }
  if (a.dryRun) { console.log('검증 통과(시험 실행 — 게시 안 함): pr'); return { ok: true, problems: [], dryRun: true } }

  if (!patch.trim() || meta.result !== '통과' || logOnly) {
    console.log(logOnly ? '인계·작업 기록 문서만 바뀜 — PR 안 만듦' : patch.trim() ? '::warning::Claude 수정이 상자 검사를 통과하지 못해 PR을 만들지 않음' : '바꾼 파일 없음 — PR 안 만듦')
    const note = noPrIssueComment(a, logOnly ? 'log-only' : patch.trim() ? 'failed' : 'unchanged')
    if (note) {
      try { await gh(await appToken(), 'POST', `repos/${a.repo}/issues/${note.number}/comments`, { body: note.body }) }
      catch (e) { console.log(`::warning::이슈 #${note.number}에 결과 안내를 남기지 못함(PR 게시 결과와 무관): ${String(e?.message ?? e).slice(0, 120)}`) }
    }
    return { ok: true, problems: [], pushed: '' }
  }
  const token = await appToken()
  try {
    if (a.fixPr) {   // 독립 검증 지적 수정: 새 PR이 아니라 원래 PR 브랜치에 커밋(게이트가 새 커밋을 다시 검증)
      const target = await gh(token, 'GET', `repos/${a.repo}/pulls/${a.fixPr}`)
      const bad = fixTargetProblem(target, a); if (bad) { console.log(`::error title=수정 대상 거절::${bad}`); return { ok: false, problems: [bad] } }
      const pushed = commitAndPush(a, token, meta.message)
      console.log(`PR #${a.fixPr} 브랜치에 수정 커밋 올림: ${pushed.slice(0, 7)}`)
      return { ok: true, problems: [], pushed }
    }
    const pushed = commitAndPush(a, token, meta.message)
    const pr = await gh(token, 'POST', `repos/${a.repo}/pulls`, prRequest(a, readDraft(a.out, 'pr-title.txt'), withItemLine(text, a.item)))
    console.log(`PR 만듦: #${pr.number}`)
    const rec = queueRecord(a)
    if (rec) await gh(token, 'POST', `repos/${a.repo}/issues/${pr.number}/comments`, { body: rec }).catch((e) => console.log(`::warning::작업 큐 기록을 남기지 못함(PR은 초안으로 남음): ${String(e?.message ?? e).slice(0, 120)}`))
    return { ok: true, problems: [], pushed, pr: pr.number }
  } finally {
    await fetch('https://api.github.com/installation/token', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((r) => process.exit(r.ok ? 0 : 1), (e) => { console.log(`::error title=Claude 결과 게시 실패::${e.message}`); process.exit(1) })
}
