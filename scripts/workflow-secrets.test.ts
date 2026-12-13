// 비밀키 최소 범위 회귀 시험: 이전 지적(변수 전체 복호화 조회·GITHUB_ENV 전달)이 다시 들어오지 않게 워크플로 실제 내용을 검사한다.
import { describe, expect, it } from 'vitest'
// @ts-expect-error mjs
import { REVIEW_JOBS } from './approval-gate.mjs'
import { execFileSync, spawnSync } from 'node:child_process'
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const DIR = resolve(__dirname, '../.github/workflows')
const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, readFileSync(join(DIR, f), 'utf8')] as const)

// 들여쓰기 기준으로 `KEY: 값` 묶음을 읽는다(값 뒤 # 주석 제거). 최상위 env는 0칸 `env:` 아래 2칸, 잡 env는 4칸 `env:` 아래 6칸.
const envBlock = (text: string, indent: number) => {
  const lines = text.split('\n'), head = lines.findIndex((l) => l === `${' '.repeat(indent)}env:`), out: Record<string, string> = {}
  if (head < 0) return out
  for (const l of lines.slice(head + 1)) {
    const m = l.match(/^(\s*)([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/)
    if (!l.trim()) continue
    if (!m || m[1].length <= indent) break
    if (m[1].length === indent + 2) out[m[2]] = m[3].replace(/\s+#.*$/, '').trim()
  }
  return out
}
// 이름이 prefix로 시작하는 단계의 `run: |` 본문(들여쓰기 제거)을 그대로 꺼낸다 — 시험이 워크플로 사본이 아니라 실제 스크립트를 실행하게.
const stepRun = (jobText: string, namePrefix: string) => {
  const lines = jobText.split('\n'), s = lines.findIndex((l) => l.trimStart().startsWith(`- name: ${namePrefix}`))
  expect(s, namePrefix).toBeGreaterThan(-1)
  const r = lines.findIndex((l, i) => i > s && /^\s+run: \|\s*$/.test(l)), ind = lines[r].search(/\S/), body: string[] = []
  for (const l of lines.slice(r + 1)) { if (l.trim() && l.search(/\S/) <= ind) break; body.push(l) }
  const cut = Math.min(...body.filter((l) => l.trim()).map((l) => l.search(/\S/)))
  return body.map((l) => l.slice(cut)).join('\n')
}

describe('Vercel 변수는 필요한 하나만 복호화', () => {
  it('어떤 워크플로도 변수 목록 조회에 decrypt=true를 쓰지 않음', () => { for (const [f, t] of files) expect(t, f).not.toMatch(/\/env\?[^"\s]*decrypt=true/) })
  it('Claude 열쇠: 목록은 복호화 없이 id만, 값은 id 한 건 조회로만 읽음', () => {
    const t = readFileSync(join(DIR, 'claude-task.yml'), 'utf8')
    expect(t).toMatch(/projects\/korea-site\/env\?teamId=/); expect(t).toMatch(/projects\/korea-site\/env\/\$eid\?teamId=/)
    expect(t).not.toMatch(/>>\s*"?\$GITHUB_ENV/); expect(t).toContain('echo "key=$k" >> "$GITHUB_OUTPUT"')
  })
  it('vercel pull(변수 전체를 파일로 받음)을 큐 워크플로에 쓰지 않음', () => { expect(readFileSync(join(DIR, 'claude-task.yml'), 'utf8')).not.toMatch(/vercel(@\S+)?\s+pull/) })
})

describe('수집 항목 보내기(ingest-send): 수집 열쇠는 한 건만 읽어 보내기 단계 하나에만', () => {
  const t = readFileSync(join(DIR, 'ingest-send.yml'), 'utf8')
  it('수동 실행·master 전용·읽기 권한만', () => {
    expect(t).toMatch(/^on:\n  workflow_dispatch:/m); expect(t).not.toMatch(/^  (push|pull_request|pull_request_target|schedule):/m)
    expect(t).toContain("if: github.ref == 'refs/heads/master'")
    expect(t.match(/^\s+[a-z-]+: (?:write|read)\s*$/gm)?.map((l) => l.trim())).toEqual(['contents: read'])
  })
  it('열쇠: Vercel에서 읽지 않고(Sensitive 변수는 값을 안 돌려줌) 설정 때와 같은 방법으로 다시 만듦 · vercel pull·GITHUB_ENV 전달 없음 · 값 가림', () => {
    expect(t).not.toMatch(/api\.vercel\.com|vercel(@\S+)?\s+pull|GITHUB_ENV/); expect(t).toContain('echo "::add-mask::$k"')
    expect(t).toContain('k=$(node scripts/ops/ingest-token.mjs)')
    // 설정(ingest-setup)이 Vercel에 넣는 값도 같은 스크립트 — 두 워크플로가 다른 방법을 쓰면 401
    const setup = readFileSync(join(DIR, 'ingest-setup.yml'), 'utf8')
    expect(setup).toContain('tok=$(node scripts/ops/ingest-token.mjs); echo "::add-mask::$tok"'); expect(setup).not.toMatch(/openssl rand/)
    expect(setup).not.toMatch(/env (rm|remove) /)   // 변수는 지우지 않고 값만 갱신
  })
  it('수집 열쇠 만들기: 같은 배포 열쇠 → 같은 값, 다른 열쇠 → 다른 값, 값에 배포 열쇠 글자가 없음, 열쇠 없으면 실패', () => {
    const run = (tok?: string) => spawnSync('node', [resolve(__dirname, 'ops/ingest-token.mjs')], { env: { PATH: process.env.PATH!, ...(tok ? { VERCEL_TOKEN: tok } : {}) }, encoding: 'utf8' })
    const a = run('vercel-token-aaaaaaaaaaaaaaaa'), a2 = run('vercel-token-aaaaaaaaaaaaaaaa'), b = run('vercel-token-bbbbbbbbbbbbbbbb')
    expect(a.status).toBe(0); expect(a.stdout).toMatch(/^[0-9a-f]{64}$/); expect(a2.stdout).toBe(a.stdout); expect(b.stdout).not.toBe(a.stdout)
    expect(a.stdout + a.stderr).not.toContain('vercel-token-a')
    const none = run(); expect(none.status).toBe(1); expect(none.stdout).toBe('')
  })
  it('VERCEL_TOKEN은 열쇠 확보 단계에만, 수집 열쇠는 보내기 단계에만, 다른 비밀값 없음', () => {
    expect(t.match(/secrets\.[A-Z_]+/g)).toEqual(['secrets.VERCEL_TOKEN'])
    expect(t.match(/steps\.key\.outputs\.key/g)).toHaveLength(1)
    const send = t.slice(t.indexOf('- name: 등록 입구로 보내기')); expect(send).toContain('INGEST_TOKEN: ${{ steps.key.outputs.key }}'); expect(send).toContain('node scripts/crawl/send.mjs "$FILE"'); expect(send).not.toContain('VERCEL_TOKEN')
  })
  it('입력값은 env로만 받고 이름 모양을 검사(실행 줄에 표현식 없음)', () => {
    expect(stepRun(t, '항목 파일 확인')).toContain("grep -qE '^[a-z0-9][a-z0-9-]{0,60}$'")
    for (const n of ['항목 파일 확인', '수집 열쇠 확보', '등록 입구로 보내기']) expect(stepRun(t, n)).not.toContain('${{')
  })
})

describe('독립 검증 장치가 워크플로·게이트에 실제로 연결', () => {
  const t = readFileSync(join(DIR, 'claude-task.yml'), 'utf8')
  it('검증 잡은 읽기 전용(쓰기 토큰·id-token 없음)이고 게시는 별도 잡(claude 앱 토큰)', () => {
    const review = t.slice(t.indexOf('\n  review:'), t.indexOf('\n  review-publish:'))
    expect(review).toContain('contents: read'); expect(review).not.toMatch(/id-token|contents: write|pull-requests: write|issues: write/)
    expect(t.slice(t.indexOf('\n  review-publish:'), t.indexOf('\n  review-gate:'))).toContain('id-token: write'); expect(t).toContain('claude-publish.mjs review')
  })
  it('검증 실행이 끝나면 결과와 상관없이 게이트를 직접 부름 — 봇이 시작한 실행은 workflow_run을 깨우지 않는다(PR #56·#57이 검증 통과 뒤에도 대기에 머묾)', () => {
    const g = t.slice(t.indexOf('\n  review-gate:'))
    expect(g).toMatch(/needs: \[review, review-publish\]/); expect(g).toMatch(/if: always\(\) && github\.event_name == 'workflow_dispatch' && inputs\.review_pr != ''/)
    expect(g).toContain('actions/workflows/approval-gate.yml/dispatches')
    // 권한은 게이트 호출 하나뿐, 저장소를 받거나 다른 열쇠를 쓰지 않는다
    expect(g.match(/^\s+[a-z-]+: (?:write|read)\s*$/gm)?.map((l) => l.trim())).toEqual(['actions: write'])
    expect(g).not.toMatch(/actions\/checkout|secrets\.|id-token/)
    // 입력값을 실행 줄에 직접 넣지 않는다(표현식은 env로만)
    expect(g.split('\n').filter((l) => /^\s+run:/.test(l)).every((l) => !l.includes('${{'))).toBe(true)
    // 게이트가 '끝난 검증 실행'으로 세는 잡 이름(REVIEW_JOBS)이 실제 잡 이름이고, 게이트 호출 잡은 그 둘이 끝난 뒤에 돈다
    for (const n of REVIEW_JOBS as string[]) { expect(t, n).toContain(`\n  ${n}:\n`); expect(g).toContain(n) }
    // 게이트는 workflow_dispatch로 불릴 수 있어야 한다
    expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/^  workflow_dispatch:/m)
  })
  it('task-pickup의 큰따옴표 지시문 안 백틱은 이스케이프 — 아니면 셸이 gh pr view를 실행해 GraphQL 권한 오류로 착수 실패', () => {
    const pickup = t.slice(t.indexOf('\n  task-pickup:'), t.indexOf('\n  claude-task:'))
    expect(pickup.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n').match(/(?<!\\)`/g)).toBeNull()
  })
  it('실행 이름이 게이트가 찾는 이름과 같음 — 따옴표로 감싸 YAML 주석(" #")으로 잘리지 않음', () => {
    expect(t).toContain("format('독립 검증 PR #{0}', inputs.review_pr)")
    const line = t.split('\n').find((l) => l.startsWith('run-name:'))!
    expect(line.startsWith('run-name: "${{')).toBe(true); expect(line).toMatch(/\}\}"\s/)
  })
  it('검증 실행이 끝나면 게이트가 바로 다시 판정(workflow_run에 claude-task 포함)', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/workflows: \[[^\]]*claude-task[^\]]*\]/))
  it('비공개 저장소: PR 커밋은 인증 있는 checkout으로 받고(인증 없는 git fetch 금지), 검증 기준 규정은 master 사본', () => {
    const review = t.slice(t.indexOf('\n  review:'), t.indexOf('\n  review-publish:'))
    expect(review).not.toMatch(/git fetch[^\n]*head_sha/); expect(review).toMatch(/uses: actions\/checkout@v4\n\s+with:\n\s+ref: \$\{\{ steps\.guard\.outputs\.head_sha \}\}/); expect(review).toContain('master-CLAUDE.md')
    // 최초 요구사항 전달(대표 2026-12-13): 검증관이 쓸 수 없는 gh pr view·gh issue view에 기대지 않고 파일로 넘기며, 확인 번호를 게시 단계가 대조한다.
    expect(review).toContain('cp "$RUNNER_TEMP/requirement.md" .claude-out/requirement.md'); expect(review).toContain('요구사항 확인 번호: $code'); expect(review).toContain('[잘림: 이 구역은 앞 $1바이트만 전달됨'); expect(review).toContain('[전달 실패: 이슈 #$n 본문을 받지 못함'); expect(review).toMatch(/작업 그룹\|closes\|fixes\|resolves\|refs/); expect(review).toContain('req_code: ${{ steps.guard.outputs.req_code }}')
    expect(review).not.toMatch(/Bash\(gh (pr view|issue view)/); expect(review).toContain('requirements: unknown'); expect(review).not.toContain('${{ steps.guard.outputs.req_code }}`')
    expect(t.slice(t.indexOf('\n  review-publish:'), t.indexOf('\n  review-gate:'))).toContain('--req-code "$REQ_CODE" --req-complete "$REQ_COMPLETE"')
    // 작업 큐의 일반 작업 판정: 큐 코드(task-hold)가 정한 값만 게시 단계로 넘어간다(모델이 도는 잡은 이 값을 바꿀 수 없다 — 워크플로 입력)
    expect(t).toContain('node scripts/work-group.mjs task-hold --repo "$REPO" --issue "$n" --item "$ikey" && normal=true'); expect(t).toContain('-f normal="$normal"'); expect(t).toContain('[ "$NORMAL" = true ] && args+=(--normal true)')
    expect(t).toContain('req_complete=false'); expect(t).toContain('req_complete: ${{ steps.guard.outputs.req_complete }}')
  })
  it('수정은 원래 PR 브랜치에(fix_pr), 큐 PR 본문 항목 키와 그룹 시작 표시 해제가 연결', () => { expect(t).toContain('fix_pr'); expect(t).toContain('--fix-pr'); expect(t).toContain('--item'); expect(t).toContain('work-group.mjs release') })
  it('큐 작업: master 체크아웃 → 기준 사본 보관 → (수정이면) PR 끝 커밋 체크아웃 순서, 게시 잡은 인증 checkout(git fetch·worktree 없음)', () => {
    const task = t.slice(t.indexOf('\n  claude-task:'), t.indexOf('\n  task-publish:'))
    const a = task.indexOf('git archive HEAD scripts'), b = task.indexOf("steps.fix.outputs.sha != ''")
    expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a); expect(task).not.toContain('trusted-src')
    const pub = t.slice(t.indexOf('\n  task-publish:'), t.indexOf('\n  review:'))
    expect(pub).toMatch(/path: pr/); expect(pub).not.toMatch(/git fetch|git worktree/)
  })
  it('실패 이중 기록 방지(task-done은 Claude 단계가 성공했을 때만) · review 작업 폴더 CLAUDE.md는 master 사본', () => {
    expect(t).toContain('CLAUDE_RESULT: ${{ needs.claude-task.result }}'); expect(t).toContain('[ "$CLAUDE_RESULT" != success ]')
    expect(t).toContain('cp "$RUNNER_TEMP/master-CLAUDE.md" CLAUDE.md')
  })
  describe('vercel-deploy 격리: 브랜치 코드가 실행되는 잡과 배포 열쇠 잡이 분리', () => {
    const v = readFileSync(join(DIR, 'vercel-deploy.yml'), 'utf8')
    const job = (name: string) => { const i = v.indexOf(`\n  ${name}:`); const rest = v.slice(i + 1); const m = rest.slice(1).search(/\n  [a-z-]+:\n/); return m < 0 ? rest : rest.slice(0, m + 1) }
    it('build 잡(브랜치 코드 실행): 비밀값·열쇠 참조 없음, 읽기 권한만', () => {
      const b = job('build'); expect(b).toContain('actions/checkout'); expect(b).not.toMatch(/secrets\.|VERCEL_TOKEN|--token/); expect(b).toContain('contents: read'); expect(b).not.toMatch(/write/)
    })
    it('열쇠를 쓰는 잡(prepare·deploy): 저장소를 체크아웃·설치·빌드하지 않음, 열쇠는 단계별로만(잡 env 아님)', () => {
      for (const n of ['prepare', 'deploy']) {
        const j = job(n); expect(j).not.toMatch(/uses: actions\/checkout|npm (ci|install)|CLI" build/); expect(j).toContain('VERCEL_TOKEN')
        expect(j.slice(0, j.indexOf('    steps:'))).not.toContain('VERCEL_TOKEN')
      }
    })
    it('prepare는 build로 공개 값(VITE_)만 넘기고, deploy는 결과물을 검증(링크·바깥 경로·크기)한 뒤 푼다', () => {
      expect(job('prepare')).toContain("grep -E '^VITE_'")
      const d = job('deploy'); expect(d).toContain('링크·특수 파일'); expect(d).toContain('output 밖 경로'); expect(d).toContain('419430400'); expect(d).toContain('--no-same-owner')
    })
    it('vercel CLI 버전 고정(@latest 금지), 쓰기 토큰은 master 전용 pickup 잡에만', () => {
      expect(v).not.toContain('vercel@latest'); expect(v).toMatch(/VERCEL_CLI: vercel@\d+\.\d+\.\d+/)
      expect(v.slice(0, v.indexOf('\njobs:'))).not.toMatch(/write/)
      const pk = job('pickup'); expect(pk).toContain("github.ref_name == 'master'"); expect(pk).toContain('issues: write')
      for (const n of ['prepare', 'build', 'deploy']) expect(job(n)).not.toMatch(/issues: write|actions: write|GITHUB_TOKEN/)
    })
    it('필수 검사 이름 deploy 유지, 순서 prepare → build → deploy → pickup', () => {
      expect(job('deploy')).toContain('needs: [prepare, build]'); expect(job('build')).toContain('needs: prepare'); expect(job('pickup')).toContain('needs: deploy')
    })

    describe('최상위 env 상속: 모든 잡(브랜치 코드가 도는 build 포함)이 물려받으므로 공개 고정값만', () => {
      const top = envBlock(v.slice(0, v.indexOf('\njobs:')), 0)
      const SECRETY = /TOKEN|SECRET|PASSWORD|_KEY$/
      it('어떤 워크플로도 최상위 env에 secrets·표현식을 두지 않음', () => {
        for (const [f, t] of files) for (const [k, val] of Object.entries(envBlock(t.slice(0, t.indexOf('\njobs:')), 0))) {
          expect(val, `${f} ${k}`).not.toMatch(/secrets\.|\$\{\{/); expect(k, f).not.toMatch(SECRETY)
        }
      })
      it('vercel-deploy 최상위 env를 실제로 읽음(빈 결과로 시험이 헛통과하지 않음)', () => {
        expect(Object.keys(top).sort()).toEqual(['PROJECT_NAME', 'VERCEL_CLI', 'VERCEL_ORG_ID'])
      })
      it('build 잡의 실제 env(최상위 + 잡)는 비밀값이 없고, 단계가 쓰는 변수는 모두 그 안에서 채워짐', () => {
        const b = job('build'), eff = { ...top, ...envBlock(b, 4) }
        for (const [k, val] of Object.entries(eff)) { expect(val, k).not.toMatch(/secrets\./); expect(k).not.toMatch(SECRETY) }
        expect(eff.VERCEL_CLI).toMatch(/^vercel@\d+\.\d+\.\d+$/); expect(eff.VERCEL_ORG_ID).toBeTruthy(); expect(eff.VERCEL_PROJECT_ID).toContain('needs.prepare.outputs.project_id')
        const used = [...b.matchAll(/\$\{?([A-Z_][A-Z0-9_]*)/g)].map((m) => m[1]).filter((n) => !/^(GITHUB|RUNNER)_/.test(n))
        expect(used.length).toBeGreaterThan(0); for (const n of used) expect(Object.keys(eff), n).toContain(n)
      })
    })

    describe('deploy 결과물 검증 단계를 실제로 실행(가짜 결과물로 거절·통과 확인)', () => {
      const script = stepRun(job('deploy'), '빌드 결과물 검증')
      it('꺼낸 단계가 실제 검증 스크립트(표현식 치환 없이 그대로 실행 가능)', () => { expect(script).toContain('tar -xf'); expect(script).not.toContain('${{') })
      const run = (make: (dir: string) => void) => {
        const dir = mkdtempSync(join(tmpdir(), 'vtar-')); mkdirSync(join(dir, 'incoming')); make(dir)
        const r = spawnSync('bash', ['-c', script], { cwd: dir, encoding: 'utf8' })
        return { code: r.status, out: `${r.stdout}${r.stderr}` }
      }
      // src 폴더의 output/ 를 묶는다. extra = tar에 그대로 넘길 추가 인자(이름 바꾸기 등).
      const put = (dir: string, files: Record<string, string>) => { for (const [p, c] of Object.entries(files)) { mkdirSync(join(dir, 'src', p, '..'), { recursive: true }); writeFileSync(join(dir, 'src', p), c) } }
      const tarUp = (dir: string, extra: string[] = [], what = ['output']) => {
        execFileSync('tar', ['-C', join(dir, 'src'), '-cf', join(dir, 'incoming/output.tar'), ...extra, ...what])
        return execFileSync('tar', ['-tvf', join(dir, 'incoming/output.tar')], { encoding: 'utf8' })
      }
      const pack = (dir: string, files: Record<string, string>, extra: string[] = [], what = ['output']) => { put(dir, files); return tarUp(dir, extra, what) }
      const ok = { 'output/config.json': '{"version":3}', 'output/static/index.html': '<div id="root"></div>' }
      it('정상 결과물은 통과하고 site/.vercel/output에 풀림', () => {
        const r = run((d) => pack(d, ok)); expect(r.out).toContain('결과물 검증 통과: 2개 파일'); expect(r.code).toBe(0)
      })
      it('심볼릭 링크가 있으면 거절', () => {
        const r = run((d) => { put(d, ok); symlinkSync('/etc/passwd', join(d, 'src/output/leak')); expect(tarUp(d)).toMatch(/^l/m) })
        expect(r.code).not.toBe(0); expect(r.out).toContain('링크·특수 파일')
      })
      it('하드 링크가 있으면 거절', () => {
        const r = run((d) => { put(d, ok); linkSync(join(d, 'src/output/config.json'), join(d, 'src/output/hard')); expect(tarUp(d)).toMatch(/^h/m) })
        expect(r.code).not.toBe(0); expect(r.out).toContain('링크·특수 파일')
      })
      it('../ 로 밖을 가리키는 경로는 거절(풀기 전에)', () => {
        // -P: GNU tar는 묶을 때 ../ 앞부분을 지우므로, 공격 결과물처럼 이름을 그대로 남긴다.
        const r = run((d) => expect(pack(d, ok, ['-P', '--transform', 's,^output/static/index.html,output/../evil,'])).toContain('output/../evil'))
        expect(r.code).not.toBe(0); expect(r.out).toContain('output 밖 경로')
      })
      it('절대 경로는 거절', () => {
        const r = run((d) => expect(pack(d, ok, ['-P', '--transform', 's,^output/static/index.html,/tmp/evil,'])).toContain('/tmp/evil'))
        expect(r.code).not.toBe(0); expect(r.out).toContain('output 밖 경로')
      })
      it('output 폴더 밖의 파일은 거절', () => {
        const r = run((d) => pack(d, { ...ok, 'other/x.js': 'x' }, [], ['output', 'other']))
        expect(r.code).not.toBe(0); expect(r.out).toContain('output 밖 경로')
      })
      it('config.json이 없으면 거절', () => {
        const r = run((d) => pack(d, { 'output/static/index.html': 'x' })); expect(r.code).not.toBe(0); expect(r.out).toContain('config.json 없음')
      })
      it('400MB를 넘으면 내용을 보기 전에 거절', () => {
        const r = run((d) => { const t = join(d, 'incoming/output.tar'); writeFileSync(t, ''); truncateSync(t, 419430401) })
        expect(r.code).not.toBe(0); expect(r.out).toContain('400MB')
      })
    })

    describe('Preview 변수 최소화: prepare가 build로 넘기는 파일에는 공개 값(VITE_)만 남음(실제 단계 실행)', () => {
      const p = job('prepare')
      const script = stepRun(p, '빌드에 넘길 값은 공개 값(VITE_)만').split('${{ steps.kind.outputs.env }}').join('preview')
      it('서버용 비밀값·주석·비슷한 이름은 지우고, 출력에는 이름만(값 없음)', () => {
        expect(script).not.toContain('${{')
        const dir = mkdtempSync(join(tmpdir(), 'vpull-')), f = join(dir, 'work/.vercel/.env.preview.local'); mkdirSync(join(dir, 'work/.vercel'), { recursive: true })
        writeFileSync(f, ['# Created by Vercel CLI', 'VITE_SUPABASE_URL="https://x.supabase.co"', 'VITE_SUPABASE_ANON_KEY="pubVALUE1"', 'ANTHROPIC_API_KEY="SECRETVALUE2"',
          'SUPABASE_SERVICE_ROLE_KEY="SECRETVALUE3"', 'VERCEL_OIDC_TOKEN="SECRETVALUE4"', 'XVITE_A="SECRETVALUE5"', ' VITE_B="SECRETVALUE6"', ''].join('\n'))
        const out = execFileSync('bash', ['-c', script], { cwd: dir, encoding: 'utf8' })
        expect(readFileSync(f, 'utf8').trim().split('\n')).toEqual(['VITE_SUPABASE_URL="https://x.supabase.co"', 'VITE_SUPABASE_ANON_KEY="pubVALUE1"'])
        expect(out).toContain('VITE_SUPABASE_URL'); expect(out).not.toMatch(/VALUE\d/)
      })
      it('VITE_ 거르기 → 아티팩트 올리기 순서, 올리는 것은 work/.vercel 하나', () => {
        const a = p.indexOf("grep -E '^VITE_'"), u = p.indexOf('actions/upload-artifact')
        expect(a).toBeGreaterThan(0); expect(u).toBeGreaterThan(a); expect(p.slice(u)).toMatch(/path: work\/\.vercel\n/)
      })
    })
  })
  it('Sensitive 변수(Vercel이 값을 안 돌려줌) 안내: ingest-setup은 owner_id 입력 경로, claude-task는 GitHub Secrets 안내', () => {
    const i = readFileSync(join(DIR, 'ingest-setup.yml'), 'utf8')
    expect(i).toContain('owner_id'); expect(i).toContain('[SENSITIVE]'); expect(i).toMatch(/\[0-9a-fA-F\]\{8\}-/)
    expect(t).toContain('Sensitive 변수는 Vercel이 값을 돌려주지 않습니다')
  })
  it('승인 게이트가 검증을 부르는 워크플로 권한(actions: write)을 가짐', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/actions: write/))
})
