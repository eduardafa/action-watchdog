import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, test } from 'node:test'
import { CheckError, MOST_BYTES, MOST_FILES, loadWorkflows, parseRepo } from './load.js'
import { MOST_STEPS, findUses, parseUses } from './uses.js'

const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1'
const inJob = (steps) => `on: push\njobs:\n  build:\n    runs-on: ubuntu-24.04\n    steps:\n${steps}`
const read = (text) => findUses('ci.yml', text)

test('every kind of uses line', () => {
  assert.deepEqual(parseUses(`actions/checkout@${sha}`), { kind: 'action', repo: 'actions/checkout', path: '', ref: sha, pin: 'commit' })
  assert.deepEqual(parseUses('github/codeql-action/init@v4'), { kind: 'action', repo: 'github/codeql-action', path: 'init', ref: 'v4', pin: 'short version' })
  assert.deepEqual(parseUses('o/r/.github/workflows/ci.yml@main'), { kind: 'workflow', repo: 'o/r', path: '.github/workflows/ci.yml', ref: 'main', pin: 'branch or named tag' })
  assert.deepEqual(parseUses('./.github/actions/setup'), { kind: 'local action', path: '.github/actions/setup', sameCommit: false })
  assert.deepEqual(parseUses('./.github/workflows/ci.yml'), { kind: 'local workflow', path: '.github/workflows/ci.yml', sameCommit: false })
  assert.deepEqual(parseUses('./'), { kind: 'local action', path: '', sameCommit: false })
  assert.deepEqual(parseUses('$/.github/actions/setup'), { kind: 'local action', path: '.github/actions/setup', sameCommit: true })
  assert.deepEqual(parseUses('$/'), { kind: 'local action', path: '', sameCommit: true })
  assert.deepEqual(parseUses('$/.github/workflows/ci.yml'), { kind: 'local workflow', path: '.github/workflows/ci.yml', sameCommit: true })
  assert.equal(parseUses('docker://alpine:3.20').pin, 'image tag')
  assert.equal(parseUses(`docker://ghcr.io/o/i@sha256:${'a'.repeat(64)}`).pin, 'digest')
})
test('how each one is pinned', () => {
  const pins = { 'v1.2.3': 'exact version', '1.2.3-beta.1': 'exact version', v4: 'short version', 'v4.1': 'short version', main: 'branch or named tag', 'release/v1': 'branch or named tag', [sha.slice(0, 7)]: 'branch or named tag' }
  for (const [ref, pin] of Object.entries(pins)) assert.equal(parseUses(`o/r@${ref}`).pin, pin, ref)
})
test('lines nobody can run are not guessed at', () => {
  for (const text of ['actions/checkout', 'o/r@${{ matrix.version }}', '../other', './a/../../b', 'o/r/../x@v1', 'docker://', 'checkout@v4', 'o/r@v1 extra', '$', '$x', '.x', '$/setup@v1', '$/../x']) assert.equal(parseUses(text), undefined, text)
})
test('says which job, step and line', () => {
  const { uses, problems } = read(`${inJob(`      - run: echo hi\n      - name: Get the code\n        uses: "actions/checkout@v4" # latest\n`)}  call:\n    uses: o/r/.github/workflows/x.yml@v1\n`)
  assert.deepEqual(problems, [])
  assert.deepEqual(uses.map((u) => [u.job, u.step, u.line, u.written]), [['build', 2, 8, 'actions/checkout@v4'], ['call', undefined, 10, 'o/r/.github/workflows/x.yml@v1']])
})
test('unusual ways to write the same thing', () => {
  const texts = ['      - {uses: actions/checkout@v4}\n', "      - 'uses': 'actions/checkout@v4'\n", '      - uses: >-\n          actions/checkout@v4\n', '      - "uses" : actions/checkout@v4\n', '      - ? uses\n        : actions/checkout@v4\n']
  for (const text of texts) assert.deepEqual(read(inJob(text)).uses.map((u) => u.written), ['actions/checkout@v4'], text)
  assert.equal(read('{"on":"push","jobs":{"a":{"steps":[{"uses":"o/r@v1"}]}}}').uses.length, 1)
  assert.equal(read(inJob('      - uses: o/r@v1\n').replaceAll('\n', '\r\n')).uses[0].written, 'o/r@v1')
})
test('reused blocks are counted in every job that uses them', () => {
  const { uses, problems } = read('jobs:\n  a:\n    steps: &shared\n      - uses: o/r@v1\n  b:\n    steps: *shared\n')
  assert.deepEqual(uses.map((u) => u.job), ['a', 'b'])
  assert.deepEqual(problems, [])
})
test('steps that run at the same time', () => {
  const { uses, problems } = read(inJob('      - run: x\n      - parallel:\n          - uses: o/a@v1\n          - run: y\n          - uses: o/b@v1\n'))
  assert.deepEqual(uses.map((u) => [u.step, u.written]), [[2, 'o/a@v1'], [2, 'o/b@v1']])
  assert.deepEqual(problems, [])
})
test('text that only looks like a uses line is left out', () => {
  const { uses, problems } = read(inJob('      # - uses: o/commented@v1\n      - run: |\n          uses: o/script@v1\n      - uses: o/r@v1\n        with:\n          uses: o/input@v1\n'))
  assert.deepEqual(uses.map((u) => u.written), ['o/r@v1'])
  assert.deepEqual(problems, [])
})
test('what we cannot read is reported, never skipped', () => {
  const problem = (text) => read(text).problems.map((p) => p.what).join()
  assert.match(problem(inJob('      - uses: o/r@${{ inputs.v }}\n')), /can't read/)
  assert.match(problem(inJob('      - uses: [a, b]\n')), /can't read/)
  assert.match(problem(inJob('      - later:\n          - uses: o/r@v1\n')), /place we don't know/)
  assert.match(problem(inJob('      - just text\n')), /not written as a step/)
  assert.match(problem('jobs:\n  a:\n    uses: actions/checkout@v4\n'), /can't read/)
  assert.match(problem('name: nothing\n'), /no jobs/)
  assert.match(problem(''), /no jobs/)
})
test('a broken file keeps what could be read and says it is broken', () => {
  const { uses, problems } = read(`${inJob('      - uses: o/r@v1\n')}  other: [unclosed\n`)
  assert.equal(uses.length, 1)
  assert.match(problems[0].what, /YAML mistake/)
})
test('a file made to be slow is stopped', () => {
  const step = '      - run: x\n'
  const job = (i) => `  j${i}:\n    steps: *s\n`
  const start = performance.now()
  const { problems } = read(`jobs:\n  a:\n    steps: &s\n${step.repeat(2000)}${Array.from({ length: 2000 }, (_, i) => job(i)).join('')}`)
  assert.ok(problems.some((p) => p.what.includes(String(MOST_STEPS))))
  assert.ok(performance.now() - start < 5000)
})
test('people paste repositories in different ways', () => {
  for (const typed of ['cli/cli', ' https://github.com/cli/cli ', 'github.com/cli/cli/tree/trunk/.github', 'https://github.com/cli/cli.git', 'git@github.com:cli/cli.git', 'https://github.com/cli/cli?tab=readme#top']) assert.equal(parseRepo(typed), 'cli/cli', typed)
  for (const typed of ['', 'cli', 'https://gitlab.com/a/b', 'a/..', 'a b/c', '<script>/x']) assert.equal(parseRepo(typed), undefined, typed)
})

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
function github({ listing, repoExists = true, files = {}, status, headers = {} }) {
  const asked = []
  globalThis.fetch = async (url) => {
    asked.push(url)
    if (status) return new Response('', { status, headers })
    if (url.endsWith('/contents/.github/workflows')) return listing ? Response.json(listing) : new Response('', { status: 404 })
    if (url.startsWith('https://api.github.com/')) return repoExists ? Response.json({}) : new Response('', { status: 404 })
    const text = files[decodeURIComponent(url.split('/').at(-1))]
    return text === undefined ? new Response('', { status: 404 }) : new Response(text)
  }
  return asked
}
const file = (name, more = {}) => ({ name, type: 'file', size: 100, ...more })
const failsWith = (reason) => (error) => error instanceof CheckError && error.reason === reason

test('reads a repository with one counted request', async () => {
  const asked = github({ listing: [file('a.yml'), file('b & c.yaml'), file('README.md')], files: { 'a.yml': inJob('      - uses: o/r@v1\n'), 'b & c.yaml': inJob('      - uses: o/r@v2\n') } })
  const result = await loadWorkflows('o/r')
  assert.deepEqual([result.files, result.uses.length, result.problems.length], [2, 2, 0])
  assert.equal(asked.filter((url) => url.startsWith('https://api.github.com/')).length, 1)
})
test('missing, private and workflow-free repositories', async () => {
  github({ repoExists: false })
  await assert.rejects(loadWorkflows('o/r'), failsWith('not found'))
  github({})
  await assert.rejects(loadWorkflows('o/r'), failsWith('no workflows'))
  github({ listing: [file('README.md')] })
  await assert.rejects(loadWorkflows('o/r'), failsWith('no workflows'))
})
test('the request limit is named, with the time it ends', async () => {
  github({ status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } })
  await assert.rejects(loadWorkflows('o/r'), (error) => failsWith('limit')(error) && error.until.getTime() === 1_800_000_000_000)
  github({ status: 429 })
  await assert.rejects(loadWorkflows('o/r'), failsWith('limit'))
  github({ status: 500 })
  await assert.rejects(loadWorkflows('o/r'), failsWith('unreachable'))
})
test('files left out are listed', async () => {
  github({ listing: [file('big.yml', { size: MOST_BYTES + 1 }), file('lies.yml'), file('link.yml', { type: 'symlink' }), file('gone.yml')], files: { 'lies.yml': 'x'.repeat(MOST_BYTES + 1) } })
  const { problems } = await loadWorkflows('o/r')
  assert.deepEqual(problems.map((p) => p.workflow), ['big.yml', 'lies.yml', 'link.yml', 'gone.yml'])
  github({ listing: Array.from({ length: MOST_FILES + 1 }, (_, i) => file(`${i}.yml`)) })
  assert.match((await loadWorkflows('o/r')).problems[0].what, /only the first 300 of 301/)
})
test('the copied yaml package is unchanged', () => {
  const folder = join(import.meta.dirname, 'yaml')
  const hash = createHash('sha256')
  for (const name of readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort()) hash.update(name.slice(folder.length)).update(readFileSync(name))
  assert.equal(hash.digest('hex'), '42d2fedc0cb9151ca58bd3d137597134216afd2920756d204c09b1351b9af960')
})
