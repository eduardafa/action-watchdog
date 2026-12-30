import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { MOST_LEVELS, MOST_OPENED, MOST_TAG_RECORDS, canChange, followUses } from './follow.js'
import { findUses, findUsesInAction } from './uses.js'

const sha = '3d3c42e5aac5ba805825da76410c181273ba90b1'
const composite = (...uses) => `runs:\n  using: composite\n  steps:\n    - run: x\n${uses.map((u) => `    - uses: ${u}\n`).join('')}`
const node = 'runs:\n  using: node24\n  main: dist/index.js\n'
const steps = (...lines) => `jobs:\n  a:\n    steps:\n${lines.map((l) => `      - ${l}\n`).join('')}`
const checkout = (inputs = '') => `{uses: actions/checkout@${sha}, with: {${inputs}}}`

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

async function follow(workflow, files, answer) {
  const asked = []
  const all = { [`actions/checkout/${sha}/action.yml`]: node, ...files }
  globalThis.fetch = async (url) => {
    const path = decodeURIComponent(url.replace(/^https:\/\/(?:raw\.githubusercontent|api\.github)\.com\//, ''))
    asked.push(path)
    return answer?.(path) ?? (path in all ? new Response(all[path]) : new Response('', { status: 404 }))
  }
  const { uses, problems } = findUses('ci.yml', workflow)
  return { ...(await followUses({ repo: 'me/app', workflows: ['ci.yml'], uses, problems })), asked }
}
const trails = (use) => use.inside.map((i) => [...i.path, i.written].join(' > '))

test('a pinned action that uses something unpinned inside is flagged, with the full path', async () => {
  const { uses: [use], problems } = await follow(steps(`uses: o/a@${sha}`), {
    [`o/a/${sha}/action.yml`]: composite('o/b/sub@v2', `o/c@${sha}`),
    'o/b/v2/sub/action.yaml': composite('o/d@main'),
    [`o/c/${sha}/action.yml`]: node,
    'o/d/main/action.yml': node,
  })
  assert.equal(canChange(use), false)
  assert.deepEqual(use.inside.filter(canChange).map((i) => i.written), ['o/b/sub@v2', 'o/d@main'])
  assert.deepEqual(trails(use), [`o/a@${sha} > o/b/sub@v2`, `o/a@${sha} > o/c@${sha}`, `o/a@${sha} > o/b/sub@v2 > o/d@main`])
  assert.deepEqual(problems, [])
})
test('a loop ends and is named', async () => {
  const { uses: [use], asked } = await follow(steps('uses: o/a@v1'), { 'o/a/v1/action.yml': composite('o/b@v1'), 'o/b/v1/action.yml': composite('O/A@v1') })
  assert.equal(use.inside.length, 2)
  assert.match(use.inside[1].stopped, /uses itself/)
  assert.equal(asked.length, 2)
})
test('an action that no longer exists is reported, directly and inside another', async () => {
  const { uses, problems } = await follow(steps('uses: o/gone@v1', 'uses: o/a@v1', 'uses: o/b@v1'), { 'o/a/v1/action.yml': composite('o/b@v1', 'o/gone@v1'), 'o/b/v1/action.yml': composite('o/gone@v1') })
  assert.match(uses[0].stopped, /gone/)
  assert.deepEqual(uses[1].inside.map((i) => Boolean(i.stopped)), [false, true, true])
  assert.deepEqual(problems.map((p) => p.action), ['o/gone@v1'])
})
test('a pin that names a tag record is followed to its commit', async () => {
  const record = 'd746ffe35508b1917358783b479e04febd2b8f71'
  const { uses, problems, asked } = await follow(steps(`uses: o/a@${record}`, `uses: o/a/sub@${record}`), {
    [`repos/o/a/git/tags/${record}`]: JSON.stringify({ object: { type: 'commit', sha } }),
    [`o/a/${sha}/action.yml`]: composite('$/x'),
    [`o/a/${sha}/x/action.yml`]: node,
    [`o/a/${sha}/sub/action.yml`]: node,
  })
  assert.deepEqual(problems, [])
  assert.deepEqual(uses.map((u) => [u.commit, u.stopped]), [[sha, undefined], [sha, undefined]])
  assert.equal(uses[0].inside[0].target.ref, sha)
  assert.equal(asked.filter((path) => path.startsWith('repos/')).length, 1)
})
test('looking up tag records never uses up the visitor\'s requests, and we say when we do not know', async () => {
  const pins = Array.from({ length: 30 }, (_, i) => `uses: o/a@${String(i).padStart(40, '0')}`)
  const { uses, asked } = await follow(steps(...pins), {})
  assert.equal(asked.filter((path) => path.startsWith('repos/')).length, MOST_TAG_RECORDS)
  assert.equal(uses.filter((u) => /could not tell/.test(u.stopped)).length, 30 - MOST_TAG_RECORDS)
  const limited = await follow(steps(pins[0], 'uses: o/b@v1'), { 'o/b/v1/action.yml': node }, (path) => (path.startsWith('repos/') ? new Response('', { status: 429 }) : undefined))
  assert.match(limited.uses[0].stopped, /could not tell/)
  assert.equal(limited.uses[1].using, 'node24')
})
test('stops at the deepest level GitHub allows, and says so', async () => {
  const files = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`o/a${i}/v1/action.yml`, composite(`o/a${i + 1}@v1`)]))
  const { uses: [use], opened } = await follow(steps('uses: o/a0@v1'), files)
  assert.equal(opened, MOST_LEVELS)
  assert.match(use.inside.at(-1).stopped, /levels deep/)
})
test('an action used many times is opened once', async () => {
  const { opened, uses } = await follow(steps('uses: o/a@v1', 'uses: o/a@v1', 'uses: O/a@v1'), { 'o/a/v1/action.yml': composite('o/b@v1', 'o/b@v1'), 'o/b/v1/action.yml': node })
  assert.equal(opened, 2)
  assert.deepEqual(uses.map((u) => u.inside.length), [2, 2, 2])
})
test('$/ means the repository of the file it is written in', async () => {
  const { uses, problems } = await follow(steps('uses: $/mine', `uses: o/a/x@${sha}`), { 'me/app/HEAD/mine/action.yml': node, [`o/a/${sha}/x/action.yml`]: composite('$/y'), [`o/a/${sha}/y/action.yml`]: node })
  assert.deepEqual(problems, [])
  assert.deepEqual(uses[1].inside[0].target, { repo: 'o/a', ref: sha, path: 'y' })
})
test('./ means the code checked out by the job', async () => {
  const files = { 'me/app/HEAD/x/action.yml': node, 'o/tools/v3/x/action.yml': node, 'o/a/v1/action.yml': composite('./x') }
  const target = async (...lines) => {
    const { uses } = await follow(steps(...lines), files)
    const last = uses.at(-1)
    return [last.target?.repo, last.target?.ref, last.target?.path, Boolean(last.unsure)]
  }
  assert.deepEqual(await target(checkout(), 'uses: ./x'), ['me/app', 'HEAD', 'x', false])
  assert.deepEqual(await target(checkout('path: ./src/'), 'uses: ./src/x'), ['me/app', 'HEAD', 'x', false])
  assert.deepEqual(await target(checkout(), checkout('repository: o/tools, ref: v3, path: t'), 'uses: ./t/x'), ['o/tools', 'v3', 'x', false])
  assert.deepEqual(await target('uses: ./x'), ['me/app', 'HEAD', 'x', true])
  assert.deepEqual(await target(checkout("ref: '${{ inputs.ref }}'"), 'uses: ./x'), ['me/app', 'HEAD', 'x', true])
  assert.deepEqual(await target(checkout("repository: '${{ inputs.repo }}'"), 'uses: ./x'), [undefined, undefined, undefined, true])
  assert.deepEqual(await target(checkout(), checkout('ref: old'), 'uses: ./x'), ['me/app', 'old', 'x', true])
  const { uses } = await follow(steps(checkout(), 'uses: o/a@v1'), files)
  assert.deepEqual(uses[1].inside[0].target, { repo: 'me/app', ref: 'HEAD', path: 'x' })
})
test('reusable workflows are followed, with their own jobs and their own ./ workflows', async () => {
  const flow = '.github/workflows'
  const { uses: [use], problems } = await follow(`jobs:\n  call:\n    uses: o/r/${flow}/x.yml@v1\n`, {
    [`o/r/v1/${flow}/x.yml`]: `${steps(checkout(), 'uses: ./x')}  b:\n    uses: ./${flow}/y.yml\n`,
    [`o/r/v1/${flow}/y.yml`]: steps('uses: o/a@v1'),
    'o/a/v1/action.yml': node,
    'me/app/HEAD/x/action.yml': node,
  })
  assert.deepEqual(problems, [])
  assert.deepEqual(use.inside.map((i) => [i.written, i.target.repo]), [[`actions/checkout@${sha}`, 'actions/checkout'], ['./x', 'me/app'], [`./${flow}/y.yml`, 'o/r'], ['o/a@v1', 'o/a']])
})
test("the repository's own workflows are not read twice, and a missing one is reported", async () => {
  const { problems, asked } = await follow('jobs:\n  a:\n    uses: ./.github/workflows/ci.yml\n  b:\n    uses: ./.github/workflows/none.yml\n', {})
  assert.deepEqual(asked, [])
  assert.match(problems[0].what, /none\.yml, which does not exist/)
})
test('kinds of action', () => {
  const kind = (text) => { const { using, uses, problems } = findUsesInAction('o/a@v1', text); return [using, uses.map((u) => u.pin), problems.length] }
  assert.deepEqual(kind(node), ['node24', [], 0])
  assert.deepEqual(kind('runs:\n  using: "docker"\n  image: Dockerfile\n'), ['docker', [], 0])
  assert.deepEqual(kind('runs:\n  using: docker\n  image: docker://alpine:3.20\n'), ['docker', ['image tag'], 0])
  assert.deepEqual(kind('inputs:\n  uses: {required: true}\nruns:\n  using: composite\n  steps: []\n'), ['composite', [], 0])
  assert.deepEqual(kind('runs:\n  using: wasm\n'), ['wasm', [], 1])
  assert.deepEqual(kind(composite('o/r@${{ inputs.v }}')), ['composite', [], 1])
  assert.deepEqual(kind('runs:\n  plugin: checkout\n'), ['built into GitHub', [], 0])
  assert.deepEqual(kind(''), [undefined, [], 1])
})
test('an action with only a Dockerfile', async () => {
  const { uses: [use], problems } = await follow(steps('uses: o/a@v1'), { 'o/a/v1/Dockerfile': 'FROM alpine' })
  assert.deepEqual([use.using, use.stopped, problems.length], ['docker', undefined, 0])
})
test('when GitHub limits downloads we stop asking and keep the rest', async () => {
  const names = Array.from({ length: 50 }, (_, i) => `uses: o/a${i}@v1`)
  const { uses, problems, asked } = await follow(steps(...names), { 'o/a0/v1/action.yml': node }, (path) => (path.startsWith('o/a0/') ? undefined : new Response('', { status: 429 })))
  assert.equal(uses[0].using, 'node24')
  assert.equal(problems.length, 49)
  assert.ok(asked.length < 10, String(asked.length))
})
test('a failed answer is not mistaken for a missing action', async () => {
  const { uses: [use], asked } = await follow(steps('uses: o/a@v1'), {}, () => new Response('', { status: 500 }))
  assert.match(use.stopped, /500/)
  assert.equal(asked.length, 1)
})
test('a repository made to be endless is stopped', async () => {
  const names = Array.from({ length: MOST_OPENED + 5 }, (_, i) => `uses: o/a${i}@v1`)
  const { opened, problems } = await follow(steps(...names), {}, () => new Response(node))
  assert.equal(opened, MOST_OPENED)
  assert.match(problems.map((p) => p.what).join(), /only the first 1000/)
})
