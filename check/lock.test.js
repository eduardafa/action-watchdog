import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { canChange, followUses } from './follow.js'
import { loadWorkflows } from './load.js'
import { LOCK_FILE, lockedCommit, readLock } from './lock.js'
import { findUses } from './uses.js'
import { STATUS, judge } from './verdict.js'

const sha = (c) => c.repeat(40)
const node = 'runs:\n  using: node24\n  main: x.js\n'
const composite = (...uses) => `runs:\n  using: composite\n  steps:\n${uses.map((u) => `    - uses: ${u}\n`).join('')}`
const steps = (...uses) => `jobs:\n  a:\n    steps:\n${uses.map((u) => `      - uses: ${u}\n`).join('')}`
const calls = (written) => `jobs:\n  a:\n    uses: ${written}\n`
const entry = (key, commit, ...uses) => `  '${key}':\n    ref: 'x'\n    commit: 'sha1-${commit}'\n    owner_id: 1\n    repo_id: 2\n${uses.length ? `    uses:\n${uses.map((u) => `      - '${u}'\n`).join('')}` : ''}`
const lock = (workflows, entries, version = 'v0.0.3') => `version: '${version}'\nworkflows:\n${Object.entries(workflows).map(([name, pins]) => `  '.github/workflows/${name}':${pins.length ? `\n${pins.map((p) => `    - '${p}'\n`).join('')}` : ' []\n'}`).join('')}dependencies:\n${entries.join('')}`

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
function serve(files) {
  const asked = []
  globalThis.fetch = async (url) => {
    const path = decodeURIComponent(url.replace(/^https:\/\/(?:raw\.githubusercontent|api\.github)\.com\//, ''))
    asked.push(path)
    return path in files ? new Response(files[path]) : new Response('', { status: 404 })
  }
  return asked
}
async function follow(workflows, lockText, files = {}) {
  const asked = serve({ ...(lockText !== undefined && { [`me/app/HEAD/${LOCK_FILE}`]: lockText }), ...files })
  const found = Object.entries(workflows).map(([name, text]) => findUses(name, text))
  const result = await followUses({ repo: 'me/app', workflows: Object.keys(workflows), uses: found.flatMap((f) => f.uses), problems: [], hasLock: lockText !== undefined })
  return { ...result, asked }
}

test('a locked workflow runs the locked commit, also inside other actions', async () => {
  const { uses: [use], problems, asked } = await follow({ 'ci.yml': steps('O/a/sub@v1') }, lock({ 'ci.yml': ['o/a@v1'] }, [entry('o/a@v1', sha('a'), 'o/b@main'), entry('o/b@main', sha('b'))]), {
    [`O/a/${sha('a')}/sub/action.yml`]: composite('o/b@main'),
    [`o/b/${sha('b')}/action.yml`]: node,
  })
  assert.deepEqual(problems, [])
  assert.equal(use.written, 'O/a/sub@v1')
  assert.deepEqual([use, ...use.inside].map((u) => [u.target.ref, u.lock, canChange(u)]), [[sha('a'), 'locked', false], [sha('b'), 'locked', false]])
  assert.ok(!asked.some((path) => /\/(v1|main)\//.test(path)))
})
test('a mix: only the listed workflow is locked', async () => {
  const files = { 'o/a/v1/action.yml': composite('o/b@v1'), [`o/a/${sha('a')}/action.yml`]: composite('o/b@v1'), 'o/b/v1/action.yml': node, [`o/b/${sha('b')}/action.yml`]: node }
  const { uses, problems } = await follow({ 'locked.yml': steps('o/a@v1'), 'free.yml': steps('o/a@v1') }, lock({ 'locked.yml': ['o/a@v1'] }, [entry('o/a@v1', sha('a'), 'o/b@v1'), entry('o/b@v1', sha('b'))]), files)
  assert.deepEqual(problems, [])
  assert.deepEqual(uses.map((u) => [u, ...u.inside].map((p) => [p.target.ref, canChange(p)])), [[[sha('a'), false], [sha('b'), false]], [['v1', true], ['v1', true]]])
})
test('a stale lock file: what it does not list is reported, and refs must be the same', async () => {
  const { uses, problems } = await follow({ 'ci.yml': steps('o/a@v2', 'o/c@v1', `o/d@${sha('d')}`) }, lock({ 'ci.yml': ['o/a@v1', 'o/c@v1'], 'other.yml': ['o/b@v1'] }, [entry('o/a@v1', sha('a')), entry('o/b@v1', sha('b')), entry('o/c@v1', sha('c'))]), {
    'o/a/v2/action.yml': node,
    [`o/c/${sha('c')}/action.yml`]: composite('o/b@v1'),
    'o/b/v1/action.yml': node,
    [`o/d/${sha('d')}/action.yml`]: node,
  })
  assert.deepEqual(uses.map((u) => u.lock), ['missing', 'locked', 'missing'])
  assert.deepEqual(problems.map((p) => [p.workflow, p.line, p.what.match(/list (.*), so/)[1]]), [['ci.yml', 4, 'o/a@v2'], ['ci.yml', 5, 'o/b@v1, used inside o/c@v1'], ['ci.yml', 6, `o/d@${sha('d')}`]])
})
test('a lock file we cannot use is reported, and the tags are used', async () => {
  const good = [entry('o/a@v1', sha('a'))]
  const list = { 'ci.yml': ['o/a@v1'] }
  for (const [text, why] of [
    [lock(list, good, 'v0.0.4'), /format v0\.0\.4, which we don’t know/],
    [lock(list, good, 'v0.0.1'), /format v0\.0\.1/],
    ['workflows: {}\n', /does not say which format/],
    ['a: [\n', /YAML mistake/],
    ['', /YAML mistake/],
    [lock(list, [entry('o/a@v1', 'zz')]), /no commit for o\/a@v1/],
    [lock(list, [entry(`o/a@${sha('a')}`, sha('b'))]), /two different commits/],
    [lock(list, [entry('o/a@v1', sha('a')), entry('O/a@v1', sha('b'))]), /two different commits/],
    [lock({ 'ci.yml': ['o/a'] }, good), /names an action in a way/],
    ["version: 'v0.0.3'\nworkflows: 3\n", /"workflows" part/],
  ]) {
    const { uses: [use], problems } = await follow({ 'ci.yml': steps('o/a@v1') }, text, { 'o/a/v1/action.yml': node })
    assert.equal(problems.length, 1, text)
    assert.match(problems[0].what, why)
    assert.deepEqual([use.target.ref, use.lock, canChange(use)], ['v1', undefined, true])
  }
})
test('branch names are case sensitive, project names and commits are not', () => {
  const pins = readLock(lock({ 'ci.yml': ['O/A@Main', `o/b@${sha('b')}`] }, [entry('o/a@Main', sha('a')), entry(`o/b@${sha('b')}`, sha('b'))])).workflows.get('.github/workflows/ci.yml')
  assert.equal(lockedCommit(pins, { repo: 'o/A', ref: 'Main' }), sha('a'))
  assert.equal(lockedCommit(pins, { repo: 'o/a', ref: 'main' }), undefined)
  assert.equal(lockedCommit(pins, { repo: 'o/b', ref: sha('B') }), sha('b'))
})
test('entries that use each other end', () => {
  const { workflows } = readLock(lock({ 'ci.yml': ['o/a@v1'] }, [entry('o/a@v1', sha('a'), 'o/b@v1'), entry('o/b@v1', sha('b'), 'o/a@v1')]))
  assert.equal(workflows.get('.github/workflows/ci.yml').size, 2)
})
test('a called workflow is not covered here, and follows the lock file of its own project', async () => {
  const { uses: [use], problems } = await follow({ 'ci.yml': calls('o/w/.github/workflows/x.yml@v1') }, lock({ 'ci.yml': [] }, []), {
    'o/w/v1/.github/workflows/x.yml': steps('o/a@v1', '$/act', 'docker://alpine:3'),
    [`o/w/v1/${LOCK_FILE}`]: lock({ 'x.yml': ['o/a@v1'] }, [entry('o/a@v1', sha('a'))]),
    [`o/a/${sha('a')}/action.yml`]: node,
    'o/w/v1/act/action.yml': composite('o/a@v1'),
  })
  assert.deepEqual(problems, [])
  assert.deepEqual([use.lock, canChange(use)], ['not covered', true])
  assert.deepEqual(use.inside.map((u) => [u.written, u.lock]), [['o/a@v1', 'locked'], ['$/act', undefined], ['docker://alpine:3', 'not covered'], ['o/a@v1', 'locked']])
})
test('a called workflow without a lock file is not locked by the caller', async () => {
  const { uses: [use], problems } = await follow({ 'ci.yml': calls('o/w/.github/workflows/x.yml@v1') }, lock({ 'ci.yml': ['o/a@v1'] }, [entry('o/a@v1', sha('a'))]), { 'o/w/v1/.github/workflows/x.yml': steps('o/a@v1'), 'o/a/v1/action.yml': node })
  assert.deepEqual(problems, [])
  assert.deepEqual(use.inside.map((u) => [u.target.ref, u.lock]), [['v1', undefined]])
})
test('nothing is called missing inside code we only guessed', async () => {
  const { uses: [use], problems } = await follow({ 'ci.yml': steps('./act') }, lock({ 'ci.yml': [] }, []), { 'me/app/HEAD/act/action.yml': composite('o/a@v1'), 'o/a/v1/action.yml': node })
  assert.deepEqual(problems, [])
  assert.equal(use.inside[0].lock, undefined)
})
test('the verdict is about the locked commit, not the tag', async () => {
  const moved = { watched: true, versions: { 'v1.0.0': sha('e') }, otherTags: {}, deleted: {}, moves: { 'v1.0.0': { first: sha('a'), to: [sha('e')] } }, rebuilds: [], attacks: [{ day: '2026-01-01', commits: [sha('e')], source: 'x' }] }
  const label = async (commit) => {
    const { uses: [use] } = await follow({ 'ci.yml': steps('o/a@v1.0.0') }, lock({ 'ci.yml': ['o/a@v1.0.0'] }, [entry('o/a@v1.0.0', commit)]), { [`o/a/${commit}/action.yml`]: node })
    return judge(use, moved, 'me/app').label
  }
  assert.equal(await label(sha('a')), STATUS.release)
  assert.equal(await label(sha('e')), STATUS.bad)
})
test('the lock file is only asked for when the repository has one', async () => {
  const listing = (...names) => JSON.stringify(names.map((name) => ({ name, type: 'file', size: 10 })))
  for (const [names, has] of [[['ci.yml'], false], [['actions.lock', 'ci.yml'], true]]) {
    serve({ 'repos/me/app/contents/.github/workflows': listing(...names), 'me/app/HEAD/.github/workflows/ci.yml': steps('o/a@v1') })
    const loaded = await loadWorkflows('me/app')
    assert.deepEqual([loaded.hasLock, loaded.workflows], [has, ['ci.yml']])
  }
  const { asked } = await follow({ 'ci.yml': steps('o/a@v1') }, undefined, { 'o/a/v1/action.yml': node })
  assert.deepEqual(asked, ['o/a/v1/action.yml'])
})
