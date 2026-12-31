import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attackOn, damage, projectsIn, storyOf } from './attack.js'

const sha = 'a'.repeat(40)
const part = (ref, more) => ({ written: `o/act@${ref}`, repo: 'o/act', kind: 'action', pin: ref === sha ? 'commit' : 'short version', target: { repo: 'o/act', ref, path: '' }, verdict: { status: 'release' }, workflow: 'a.yml', ...more })
const inside = (file) => ({ path: ['x'], workflow: undefined, action: file })
const job = (name, actions, more) => ({ workflow: 'a.yml', job: name, actions, oidc: false, writes: [], writesEverything: false, passesAllSecrets: false, secrets: { names: [], all: false, someUnknown: false }, ...more })
const names = (jobs) => jobs.map((j) => j.job)

test('a moved tag reaches jobs that use a tag, not ones that use a commit or a locked version', () => {
  const jobs = [job('tag', [part('v1')]), job('commit', [part(sha)]), job('locked', [part('v1', { lock: 'locked' })]), job('other', [])]
  const attack = attackOn('O/Act', 'me/app', jobs)
  assert.deepEqual(names(attack.hit), ['tag'])
  assert.equal(attack.using.length, 3)
  assert.match(storyOf(attack).now, /^1 job in 1 workflow would run the bad code\./)
  assert.match(storyOf(attack).other, /^2 other jobs use an exact commit.*no job would run it/)
})
test('pinning helps in your own files, not inside other people’s', () => {
  const jobs = [job('own action', [part('v1', inside('me/app/.github/actions/x@HEAD'))]), job('hidden', [part('v1', inside(`some/action@${sha}`))])]
  const attack = attackOn('o/act', 'me/app', jobs)
  assert.deepEqual(names(attack.hit), ['own action', 'hidden'])
  assert.deepEqual(names(attack.after), ['hidden'])
  assert.match(storyOf(attack).other, /leave 1 job at risk/)
})
test('when everything is pinned, it says what tags would have cost', () => {
  const jobs = [job('publish', [part(sha)], { oidc: true })]
  const { now, other } = storyOf(attackOn('o/act', 'me/app', jobs))
  assert.match(now, /^No job would run the bad code/)
  assert.match(other, /If it used a tag instead, it would be hit\. It could sign in to other services\.$/)
})
test('the damage comes from what the jobs can reach', () => {
  const secret = { secrets: { names: ['A'], all: false, someUnknown: false } }
  assert.equal(damage([job('a', [], secret), job('b', [], { ...secret, oidc: true, writes: ['contents'] })]), 'Of these, both could leak secrets, 1 could sign in to other services and 1 could change this repository.')
  assert.match(damage([job('a', [])]), /^We see no secrets/)
})
test('projects at risk come first, and own code is not offered', () => {
  const jobs = [job('a', [part(sha), part('v1', { target: { repo: 'x/loose', ref: 'v1', path: '' } }), part('v1', { target: { repo: 'me/app', ref: 'v1', path: '' } })]), job('b', [part(sha)]), job('c', [{ kind: 'image', written: 'docker://a', verdict: { status: 'image' } }])]
  assert.deepEqual(projectsIn('me/app', jobs), [{ project: 'x/loose', jobs: 1, hit: 1 }, { project: 'o/act', jobs: 2, hit: 0 }])
})
