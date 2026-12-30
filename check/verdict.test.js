import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, afterEach, test } from 'node:test'
import { STATUS, judge, judgeAll } from './verdict.js'

const sha = (c) => c.repeat(40)
const rebuild = (label, more) => ({ path: '', sha: sha('a'), tag: 'v1.0.0', label, detail: 'why', ...more })
const record = (more) => ({ repo: 'o/r', watched: true, versions: { 'v1.0.0': sha('a'), 'v1.1.0': sha('b') }, otherTags: { v1: sha('b') }, deleted: {}, moves: {}, rebuilds: [], attacks: [], ...more })
const use = (ref, more) => ({ kind: 'action', using: 'node24', target: { repo: 'o/r', ref, path: '' }, ...more })
const status = (u, r = record()) => judge(u, r, 'me/app').label

test('a rebuilt commit', () => {
  const one = (label) => record({ rebuilds: [rebuild(label)] })
  for (const ref of ['v1.0.0', sha('a'), sha('A'), 'refs/tags/v1.0.0']) assert.equal(status(use(ref), one('Matches')), STATUS.matches, ref)
  assert.equal(status(use('v1.0.0'), one('Matches except formatting')), STATUS.matches)
  assert.equal(status(use('v1.0.0'), one('Under review')), STATUS.differs)
  assert.match(judge(use('v1.0.0'), one('Explained'), 'me/app').detail, /We know why/)
  assert.equal(status(use('v1.0.0'), one('Can’t check')), STATUS.release)
})
test('a result never speaks for another commit or another action', () => {
  const known = record({ rebuilds: [rebuild('Matches')] })
  assert.equal(status(use('v1.1.0'), known), STATUS.release)
  assert.equal(status(use('v1'), known), STATUS.release)
  assert.equal(status(use('v1.0.0', { target: { repo: 'o/r', ref: 'v1.0.0', path: 'other' } }), known), STATUS.release)
})
test('a commit from a known attack', () => {
  const attacked = record({ attacks: [{ day: '2026-01-01', commits: [sha('e')], source: 'https://example.com' }] })
  assert.equal(status(use(sha('e')), attacked), STATUS.bad)
  assert.equal(status(use('v1.0.0'), attacked), STATUS.release)
  assert.equal(status(use('v2.0.0'), { ...attacked, versions: { 'v2.0.0': sha('e') } }), STATUS.bad)
  assert.equal(status(use(sha('e')), { watched: false, attacks: attacked.attacks }), STATUS.bad)
  assert.equal(status(use('v1.0.0'), { watched: false, attacks: attacked.attacks }), STATUS.unwatched)
})
test('a version that moved', () => {
  const moved = record({ versions: { 'v1.0.0': sha('c') }, otherTags: { v1: sha('c') }, moves: { 'v1.0.0': { first: sha('a'), to: [sha('c')] } }, rebuilds: [rebuild('Matches', { sha: sha('c') })] })
  assert.equal(status(use('v1.0.0'), moved), STATUS.moved)
  assert.equal(status(use(sha('c')), moved), STATUS.moved)
  assert.equal(status(use('v1'), moved), STATUS.moved, 'v1 leads to the same moved code')
  assert.equal(status(use(sha('a')), moved), STATUS.release, 'the original commit is still the original release')
  const back = record({ moves: { 'v1.0.0': { first: sha('a'), to: [sha('c'), sha('a')] } } })
  assert.match(judge(use('v1.0.0'), back, 'me/app').detail, /moved back/)
  assert.equal(status(use(sha('a')), back), STATUS.release)
})
test('commits and tags we do not know', () => {
  assert.equal(status(use(sha('d'))), STATUS.unrecognised)
  assert.equal(status(use('main')), STATUS.unrecognised)
  assert.equal(status(use('constructor')), STATUS.unrecognised)
  assert.equal(status(use('v2'), record({ otherTags: { v2: sha('d') } })), STATUS.unrecognised, 'a short tag away from every version')
  assert.match(judge(use(sha('d')), record({ otherTags: { v2: sha('d') } }), 'me/app').detail, /^v2 points here/)
  assert.equal(status(use(sha('d')), record({ deleted: { 'v0.9.0': sha('d') } })), STATUS.release)
  assert.match(judge(use('v0.9.0'), record({ deleted: { 'v0.9.0': sha('d') } }), 'me/app').detail, /deleted/)
})
test('nothing to rebuild needs a known release first', () => {
  for (const more of [{ using: 'composite' }, { using: 'docker' }, { kind: 'workflow', using: undefined }]) {
    assert.equal(status(use('v1.0.0', more)), STATUS.nothing)
    assert.equal(status(use(sha('d'), more)), STATUS.unrecognised)
    assert.equal(status(use('v1.0.0', more), { watched: false, attacks: [] }), STATUS.unwatched)
  }
  assert.equal(status(use('v1.0.0', { using: 'docker', readyMadeImage: true })), STATUS.release)
  assert.equal(status(use('v1.0.0', { using: undefined, stopped: 'gone' })), STATUS.release)
})
test('what has no verdict says so', () => {
  assert.equal(judge(use('v1.0.0'), undefined, 'me/app').label, STATUS.unwatched)
  assert.equal(judge(use('v1.0.0'), { failed: true }, 'me/app').label, STATUS.failed)
  assert.equal(status({ kind: 'image' }), STATUS.image)
  assert.equal(status(use('v1.0.0', { unsure: 'x' }), record({ rebuilds: [rebuild('Matches')] })), STATUS.depends)
  assert.equal(status(use('HEAD', { kind: 'local action', target: { repo: 'Me/App', ref: 'HEAD', path: 'x' } })), STATUS.own)
  assert.equal(status(use('HEAD', { kind: 'local action' })), STATUS.unrecognised)
})
test('a tag record is judged by the commit behind it', () => {
  assert.equal(status(use(sha('9'), { commit: sha('a') }), record({ rebuilds: [rebuild('Matches')] })), STATUS.matches)
})
test('no status calls anything safe', () => {
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, 'verdict.js'), 'utf8'), /\b(safe|secure|dangerous)\b/i)
})

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const site = mkdtempSync(join(tmpdir(), 'known-'))
after(() => rmSync(site, { recursive: true, force: true }))
execFileSync(process.execPath, [join(import.meta.dirname, '../page/build.ts'), site])
function serve(broken) {
  const asked = []
  globalThis.fetch = async (url) => {
    const path = decodeURIComponent(new URL(url).pathname)
    asked.push(path)
    if (broken?.test(path)) return new Response('', { status: 503 })
    try { return new Response(readFileSync(join(site, path))) } catch { return new Response('', { status: 404 }) }
  }
  return asked
}
const remote = (repo, ref, more) => ({ kind: 'action', using: 'node24', target: { repo, ref, path: '' }, inside: [], ...more })
const address = 'https://site.example/known/'

test('the published files give the right answers, and only the needed ones are loaded', async () => {
  const cases = JSON.parse(readFileSync(join(import.meta.dirname, '../replay/cases.json'), 'utf8'))
  const asked = serve()
  const inner = remote('Education/Autograding', '8a95faf71250cf7b1a6879a63cbe82ffb0aac7f4')
  const { uses, checked } = await judgeAll('me/app', [
    remote('oven-sh/setup-bun', '3d267786b128fe76c2f16a390aa2448b815359f3', { inside: [inner] }),
    remote('github-education-resources/autograding', '8a95faf71250cf7b1a6879a63cbe82ffb0aac7f4'),
    remote('nobody/unknown', 'v1'),
    ...cases.flatMap((c) => Object.values(c.moved).map((commit) => remote(c.repo, commit))),
  ], address)
  assert.ok(!Number.isNaN(Date.parse(checked)))
  assert.deepEqual(uses.slice(0, 3).map((u) => u.verdict.label), [STATUS.matches, STATUS.differs, STATUS.unwatched])
  assert.equal(uses[0].inside[0].verdict.label, STATUS.differs)
  assert.deepEqual([...new Set(uses.slice(3).map((u) => u.verdict.label))], [STATUS.bad])
  assert.equal(asked.length, 1 + 2 + cases.length)
})
test('a record that does not load is not mistaken for an unwatched project', async () => {
  serve(/setup-bun/)
  assert.equal((await judgeAll('me/app', [remote('oven-sh/setup-bun', 'v2.1.2')], address)).uses[0].verdict.label, STATUS.failed)
  serve(/index/)
  const { uses, checked } = await judgeAll('me/app', [remote('nobody/unknown', 'v1')], address)
  assert.deepEqual([uses[0].verdict.label, checked], [STATUS.failed, undefined])
})
