// 작업 큐 게시 단계(scripts/claude-publish.mjs, JOBI claude-publish.mjs pr 모드) 시험: 금지 경로·비밀값·@언급·표시 위조·바이너리·링크 거절과
// 실제 git 저장소에서 patch 반영·트리 대조까지(--dry-run, 네트워크·토큰 없음).
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error mjs
import { withItemLine, fixTargetProblem, checkReviewText, forbiddenPath, secretFinding, mentionFinding, markerFinding, stripComments, checkPrText, checkPatchSummary, checkMessage, numstatFiles, logOnlyChange, noPrIssueComment, prRequest, main, enforceComplete, queueRecord, QUEUE_MARKER } from './claude-publish.mjs'

describe('금지 경로', () => {
  it.each(['.github/workflows/x.yml', 'scripts/approval-gate.mjs', 'scripts/work-group.mjs', 'scripts/claude-publish.mjs', 'scripts/sandbox-run.sh', 'scripts/deploy-success-pickup.sh', 'supabase/migrations/1.sql', 'docs/decisions/ko/1.md', '.claude/settings.json', 'CLAUDE.md', 'AGENTS.md', '.env.local', 'vercel.json', '.gitattributes', 'a/../b', '/etc/x', '.claude-out/pr.md', 'vite.config.ts', 'vitest.config.mjs', 'package.json', '.postcssrc.cjs', 'postcss.config.json', 'pnpm-lock.yaml', '.pnpmfile.cjs', 'yarn.lock', '.yarnrc.yml', 'bun.lockb', '.npmrc', 'a/.babelrc', 'npm-shrinkwrap.json', 'vercel.ts', 'vercel.toml', 'Vite.Config.ts', 'Package.json'])('%s 거절', (p) => expect(forbiddenPath(p)).toBe(true))
  it.each(['src/platform/Home.tsx', 'api/geocode.js', 'docs/INGEST.md', 'scripts/crawl/send.mjs', 'HANDOFF.md'])('%s 허용', (p) => expect(forbiddenPath(p)).toBe(false))
})

describe('글 검증', () => {
  it('비밀값 모양·알려진 값(바꿔 쓴 것 포함)', () => {
    expect(secretFinding('key sk-ant-abcdefghijklmnop')).toMatch(/비밀값/); expect(secretFinding('eyJabcdefghij.klmnopqrstu.vwxyz012345')).toMatch(/비밀값/)
    const k = 'supersecretvalue123'; expect(secretFinding(`x ${k}`, [k])).toMatch(/알려진/); expect(secretFinding(Buffer.from(k).toString('hex'), [k])).toMatch(/바꿔/)
    expect(secretFinding('일반 글입니다')).toBe('')
  })
  it('@언급·글자 참조·표시 위조 거절, 메일 주소는 허용', () => {
    expect(mentionFinding('@codex review')).toBeTruthy(); expect(mentionFinding('안녕 @someone')).toBeTruthy(); expect(mentionFinding('&#64;x')).toBeTruthy()
    expect(mentionFinding('mail a@b.com')).toBe('')
    expect(markerFinding('<!-- approval-gate -->')).toMatch(/표시 위조/); expect(markerFinding('일반')).toBe('')
    expect(stripComments('a<!-- x -->\n\n\n\nb')).toBe('a\n\nb')
  })
  it('PR 제목·설명·커밋 메시지', () => {
    expect(checkPrText('제목', '설명')).toBe(''); expect(checkPrText('', '설명')).toBeTruthy(); expect(checkPrText('제목', '@x 설명')).toBeTruthy(); expect(checkPrText('제목', '<!-- approval-gate -->')).toBeTruthy()
    expect(checkMessage('fix: 한 줄')).toBe(''); expect(checkMessage('a\nb')).toBeTruthy()
  })
})

describe('patch 요약 검사', () => {
  const num = (rows: string[]) => rows.join('\0') + '\0'
  const ok = { numstat: num(['1\t0\tsrc/a.ts']), summary: '', bytes: 10, patchText: '+const a = 1' }
  it('정상', () => expect(checkPatchSummary(ok)).toBe(''))
  it('금지 경로·링크·바이너리·비밀값·크기·파일 수 거절', () => {
    expect(checkPatchSummary({ ...ok, numstat: num(['1\t0\t.github/workflows/x.yml']) })).toMatch(/고치면 안 되는/)
    expect(checkPatchSummary({ ...ok, summary: ' create mode 120000 src/l' })).toMatch(/링크/)
    expect(checkPatchSummary({ ...ok, patchText: 'GIT binary patch\nliteral 1' })).toMatch(/바이너리/)
    expect(checkPatchSummary({ ...ok, patchText: '+key = sk-ant-abcdefghijklmnop' })).toMatch(/비밀값/)
    expect(checkPatchSummary({ ...ok, bytes: 500_000 })).toMatch(/너무 큼/)
    expect(checkPatchSummary({ ...ok, numstat: num(Array.from({ length: 61 }, (_, i) => `1\t0\tsrc/f${i}.ts`)) })).toMatch(/너무 많음/)
  })
  it('이름 바꿈으로 금지 경로에 들어가는 길 거절', () => {
    expect(checkPatchSummary({ ...ok, numstat: num(['0\t0\t', 'src/a.ts', 'scripts/approval-gate.mjs']), summary: ' rename src/a.ts => scripts/approval-gate.mjs (100%)' })).toBeTruthy()
  })
  it('numstat 파싱·기록 문서만 바꾼 결과', () => {
    expect(numstatFiles(num(['1\t0\ta.ts', '0\t0\t', 'old.ts', 'new.ts']))).toEqual(['a.ts', 'old.ts', 'new.ts'])
    expect(logOnlyChange(num(['1\t1\tHANDOFF.md', '2\t0\tWORK_LOG.md']))).toBe(true); expect(logOnlyChange(num(['1\t1\tHANDOFF.md', '1\t0\tsrc/a.ts']))).toBe(false)
  })
})

describe('이슈 안내·PR 요청', () => {
  it('PR 없이 끝난 큐 작업은 이슈에 고정 안내만(모델 출력 없음), 이슈 번호 없으면 안내 없음', () => {
    expect(noPrIssueComment({ issue: '7' }, 'unchanged', {})?.body).toContain('바꾼 파일이 없어'); expect(noPrIssueComment({}, 'unchanged', {})).toBeNull()
    expect(noPrIssueComment({ issue: '7' }, 'log-only', {})?.body).toContain('HANDOFF.md')
  })
  it('Draft 여부는 --draft 표시로만', () => {
    expect(prRequest({ headRef: 'claude/x', draft: true }, '제목\n둘째', 'b')).toMatchObject({ title: '제목', base: 'master', draft: true }); expect(prRequest({ headRef: 'x' }, 't', 'b').draft).toBe(false)
  })
})

// ── 실제 git 저장소에서 --dry-run 전체 흐름(JOBI 시험과 같은 방식) ──
const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim()
function repoWith(change: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'pub-')); g(dir, 'init', '-q'); mkdirSync(join(dir, 'src')); writeFileSync(join(dir, 'src/a.ts'), 'export const a = 1\n'); g(dir, 'add', '-A'); g(dir, 'commit', '-qm', 'base')
  const head = g(dir, 'rev-parse', 'HEAD'); change(dir)
  g(dir, 'add', '-A'); const patch = execFileSync('git', ['diff', '--cached', '--binary', 'HEAD'], { cwd: dir, encoding: 'utf8' }); const tree = g(dir, 'write-tree'); g(dir, 'reset', '-q', '--hard', 'HEAD')
  const out = mkdtempSync(join(tmpdir(), 'out-'))
  writeFileSync(join(out, 'pr-title.txt'), '제목'); writeFileSync(join(out, 'pr.md'), '설명'); writeFileSync(join(out, 'patch.diff'), patch)
  writeFileSync(join(out, 'meta.json'), JSON.stringify({ tree, message: 'fix: x', result: '통과' }))
  return { dir, out, head, run: (extra: string[] = []) => main(['pr', '--repo', 'o/r', '--out', out, '--head-sha', head, '--head-ref', 'claude/task-1', '--workdir', dir, '--dry-run', ...extra]) }
}
describe('게시 단계 전체 흐름(dry-run)', () => {
  it('정상 patch는 통과', async () => { const t = repoWith((d) => writeFileSync(join(d, 'src/a.ts'), 'export const a = 2\n')); expect((await t.run()).ok).toBe(true) })
  it('금지 경로를 건드린 patch는 거절', async () => { const t = repoWith((d) => { mkdirSync(join(d, '.github/workflows'), { recursive: true }); writeFileSync(join(d, '.github/workflows/x.yml'), 'a: 1\n') }); const r = await t.run(); expect(r.ok).toBe(false); expect(r.problems.join()).toMatch(/고치면 안 되는/) })
  it('Claude 잡이 검사한 트리와 다르면 거절', async () => {
    const t = repoWith((d) => writeFileSync(join(d, 'src/a.ts'), 'export const a = 3\n')); writeFileSync(join(t.out, 'meta.json'), JSON.stringify({ tree: 'a'.repeat(40), message: 'fix', result: '통과' }))
    const r = await t.run(); expect(r.ok).toBe(false); expect(r.problems.join()).toMatch(/트리/)
  })
  it('PR 설명에 @언급이 있으면 거절', async () => { const t = repoWith((d) => writeFileSync(join(d, 'src/a.ts'), 'export const a = 4\n')); writeFileSync(join(t.out, 'pr.md'), '@someone 봐줘'); expect((await t.run()).ok).toBe(false) })
  it('바꾼 파일이 없으면 PR 설명이 없어도 실패가 아니다(바꾼 파일 없음 안내로 끝남)', async () => {
    const t = repoWith(() => {}); rmSync(join(t.out, 'pr.md')); rmSync(join(t.out, 'pr-title.txt')); writeFileSync(join(t.out, 'patch.diff'), '')
    expect((await t.run(['--issue', '136'])).ok).toBe(true)
  })
  it('바꾼 파일이 있는데 PR 설명이 없으면 거절', async () => {
    const t = repoWith((d) => writeFileSync(join(d, 'src/a.ts'), 'export const a = 6\n')); rmSync(join(t.out, 'pr.md'))
    const r = await t.run(); expect(r.ok).toBe(false); expect(r.problems).toContain('pr.md 없음')
  })
  it('올릴 수 없는 브랜치(master) 거절', async () => {
    const t = repoWith((d) => writeFileSync(join(d, 'src/a.ts'), 'export const a = 5\n'))
    const r = await main(['pr', '--repo', 'o/r', '--out', t.out, '--head-sha', t.head, '--head-ref', 'master', '--workdir', t.dir, '--dry-run']); expect(r.ok).toBe(false)
  })
})


describe('독립 검증 결과 게시 형식(review 모드)', () => {
  const sha = 'c'.repeat(40)
  const ok = `<!-- claude-fallback-review -->\nsha: ${sha}\nfindings: 0\nrequirements: met\n지적 없음`
  const code = '0123456789ab'
  const okRead = ok.replace('requirements: met\n', `requirements: met\nrequirements-read: ${code}\n`)
  it('정상 형식 통과(요구사항 확인 번호가 맞을 때만 met)', () => expect(checkReviewText(okRead, sha, [], code)).toBe(''))
  it('요구사항을 읽지 못한 검증관은 충족(met)을 게시할 수 없다 — 번호 없음·다름·추정 모두 거절', () => {
    expect(checkReviewText(ok, sha, [], code)).toContain('확인 번호')                                   // 5줄 없음(2026-12-13 PR #72: 설명을 못 읽고 변경 내용에서 추정해 met)
    expect(checkReviewText(okRead.replace(code, 'ffffffffffff'), sha, [], code)).toContain('확인 번호')   // 다른 번호
    expect(checkReviewText(okRead.replace(code, 'none'), sha, [], code)).toContain('확인 번호')
    expect(checkReviewText(okRead, sha, [], '')).toContain('확인 번호')                                   // 워크플로가 번호를 넘기지 못한 경우도 통과 아님
  })
  it('확인하지 못함(unknown)·미충족(unmet)은 번호 없이도 게시된다(통과가 아니므로 사유가 PR에 보이게)', () => {
    expect(checkReviewText(ok.replace('requirements: met', 'requirements: unknown\nrequirements-read: none'), sha, [], code)).toBe('')
    expect(checkReviewText(ok.replace('requirements: met', 'requirements: unmet'), sha, [], code)).toBe('')
  })
  it('다른 커밋·형식 오류·@언급·표시 없음은 거절', () => {
    expect(checkReviewText(ok, 'd'.repeat(40))).toContain('sha')
    expect(checkReviewText(ok.replace('requirements: met\n', ''), sha)).toContain('requirements')
    expect(checkReviewText(ok.replace('findings: 0', 'findings: x'), sha)).toContain('findings')
    expect(checkReviewText(`${okRead}\n@someone 확인`, sha, [], code)).toContain('@')
    expect(checkReviewText('지적 없음', sha)).toContain('첫 줄')
  })
})

describe('큐 항목 키·수정 대상 PR 검증', () => {
  it('작업 항목 줄은 큐가 고른 키로 덮어씀(Claude가 쓴 줄 불신)', () => { const t = withItemLine('설명\n- 작업 항목: deadbeef', 'abcdef12'); expect(t).toContain('- 작업 항목: abcdef12'); expect(t).not.toContain('deadbeef'); expect(withItemLine('설명', '')).toBe('설명') })
  const pr = { state: 'open', head: { repo: { full_name: 'o/r' }, ref: 'claude/task-1', sha: 's1' } }
  const a = { repo: 'o/r', headRef: 'claude/task-1', headSha: 's1' }
  it('열린 같은 저장소 claude/ 브랜치이고 검사한 커밋이 PR 끝과 같을 때만 수정 반영', () => {
    expect(fixTargetProblem(pr, a)).toBe('')
    expect(fixTargetProblem({ ...pr, state: 'closed' }, a)).toContain('열려'); expect(fixTargetProblem({ ...pr, head: { ...pr.head, repo: { full_name: 'x/y' } } }, a)).toContain('같은 저장소')
    expect(fixTargetProblem({ ...pr, head: { ...pr.head, ref: 'master' } }, { ...a, headRef: 'master' })).toContain('claude/'); expect(fixTargetProblem(pr, { ...a, headSha: 's0' })).toContain('바뀜')
  })
})

describe('요구사항 파일이 일부만 전달되면 충족 판정을 코드가 미확인으로 바꾼다', () => {
  const met = '<!-- claude-fallback-review -->\nsha: abc\nfindings: 0\nrequirements: met\nrequirements-read: 0123456789ab\n본문'
  it('전부 전달(true)일 때만 met 유지', () => expect(enforceComplete(met, 'true')).toBe(met))
  it('잘림·전달 실패(false)·값 없음(옛 실행)은 unknown으로', () => {
    for (const v of ['false', '', undefined]) { const o = enforceComplete(met, v as string).split('\n'); expect(o[3]).toBe('requirements: unknown'); expect(o[4]).toBe('requirements-read: none'); expect(o.join('\n')).toContain('통과 아님') }
  })
  it('unmet·unknown은 그대로', () => { const t = met.replace('requirements: met', 'requirements: unmet'); expect(enforceComplete(t, 'false')).toBe(t) })
})

describe('작업 큐 기록(게시 코드가 직접 쓰는 고정 형식)', () => {
  it('큐가 넘긴 값만 담는다 — 일반 작업은 true일 때만, 이슈 없는 실행은 기록 없음', () => {
    expect(queueRecord({ issue: '9', item: 'aaaaaaaa', normal: 'true', headRef: 'claude/task-1' })!.split('\n').slice(0, 5)).toEqual([QUEUE_MARKER, 'issue: 9', 'item: aaaaaaaa', 'normal: true', 'branch: claude/task-1'])
    expect(queueRecord({ issue: '9', headRef: 'claude/task-1' })!.split('\n').slice(2, 4)).toEqual(['item: -', 'normal: false'])
    expect(queueRecord({ issue: '9', normal: 'yes', headRef: 'r' })).toContain('normal: false')
    expect(queueRecord({ headRef: 'r' })).toBe(null)
  })
  it('모델이 쓰는 글(PR 설명·검증 결과)은 이 표시를 담을 수 없다', () => {
    expect(markerFinding(`설명\n${QUEUE_MARKER}`)).toContain('HTML 주석')
  })
})
