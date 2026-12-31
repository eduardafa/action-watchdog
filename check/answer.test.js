import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adviceFor, answerFor, countByStatus, distinct, looseInside, messageFor, toPin } from './answer.js'
import { CheckError } from './load.js'

const sha = 'a'.repeat(40)
const checked = '2026-12-30T00:00:00Z'
let line = 0
const use = (written, status, more = {}) => {
  const [name, ref] = written.split('@')
  const [owner, project, ...path] = name.split('/')
  const repo = `${owner}/${project}`
  return { workflow: 'a.yml', line: ++line, job: 'build', kind: 'action', written, repo, path: path.join('/'), ref, pin: ref === sha ? 'commit' : 'short version', target: { repo, ref, path: path.join('/') }, verdict: { status, sha, version: 'v1.2.3', detail: 'x', ...more.verdict }, inside: [], ...more.use }
}
const answer = (uses, more) => answerFor({ uses, problems: [], checked, ...more })

test('the worst finding leads the answer', () => {
  const uses = [use('o/a@v1', 'matches'), use('o/b@v1', 'differs'), use('o/c@v1', 'unwatched')]
  assert.match(answer(uses).title, /1 action here did not match its source/)
  uses.push(use('o/d@v1', 'moved'))
  assert.match(answer(uses).title, /1 action here uses a version that moved/)
  uses.push(use('o/e@v1', 'bad'), use('o/f@v1', 'bad'))
  assert.match(answer(uses).title, /2 actions here come from a known attack/)
  assert.match(answer(uses).text, /^1 action uses a version that moved after release\. 1 action did not match its source\./)
  assert.match(answer(uses).text, /1 action is a release we know\. We can’t answer for the other one\./)
})
test('what we cannot answer is always counted', () => {
  for (const status of ['unrecognised', 'unwatched', 'image', 'depends', 'failed']) {
    const { title, text, tone } = answer([use('o/a@v1', 'matches'), use('o/b@v1', status)])
    assert.match(title, /^1 of 2 /, status)
    assert.match(text, /can’t answer for the other one/)
    assert.notEqual(tone, 'good')
  }
  assert.match(answer([use('o/b@v1', 'unwatched')]).title, /can’t answer for the one outside action/)
})
test('a good answer needs everything read and known', () => {
  const uses = [use('o/a@v1', 'matches'), use('o/b@v1', 'nothing'), use('o/c@v1', 'differs', { verdict: { explained: true } })]
  assert.equal(answer(uses).tone, 'good')
  assert.match(answer(uses).title, /^All 3 /)
  const partly = answer(uses, { problems: [{ what: 'x' }] })
  assert.equal(partly.tone, 'look')
  assert.match(partly.text, /not complete/)
  assert.equal(answer([], { problems: [{ what: 'x' }] }).tone, 'look')
  assert.equal(answer([use('o/a@v1', 'failed')], { checked: undefined }).title, 'We can’t answer right now')
})
test('one action used in many places counts once, and own code is left out', () => {
  const uses = [use('o/a@v1', 'matches'), use('O/a@v1', 'matches'), use('me/x@HEAD', 'own'), use('o/a@v2', 'matches')]
  assert.deepEqual(distinct(uses).map((a) => a.name), ['o/a@v1', 'o/a@v2'])
  assert.deepEqual(countByStatus(distinct(uses)), [{ status: 'matches', label: 'Matches its source', number: 2 }])
})
test('a pin is only suggested for a release we have no doubt about', () => {
  const pin = (u) => toPin('me/app', [u], [])[0]
  assert.equal(pin(use('o/a/sub@v1', 'matches')).replacement, `o/a/sub@${sha} # v1.2.3`)
  for (const status of ['differs', 'unrecognised', 'unwatched', 'failed']) assert.equal(pin(use('o/a@v1', status)).replacement, undefined, status)
  assert.match(pin(use('o/a@v1', 'image', { use: { kind: 'image' } })).how, /digest/)
  for (const status of ['bad', 'moved']) assert.equal(pin(use('o/a@v1', status)), undefined, status)
  assert.equal(pin(use(`o/a@${sha}`, 'matches')), undefined)
  assert.equal(pin(use('o/a@v1', 'matches', { use: { lock: 'locked' } })), undefined)
  assert.equal(pin(use('Me/App/x@main', 'unwatched')), undefined, 'own code')
})
test('pins in jobs with something to lose come first', () => {
  const uses = [use('o/often@v1', 'matches'), use('o/often@v1', 'matches'), use('o/risky@v1', 'matches', { use: { job: 'publish' } })]
  const jobs = [{ workflow: 'a.yml', job: 'build', exposed: false }, { workflow: 'a.yml', job: 'publish', exposed: true }]
  assert.deepEqual(toPin('me/app', uses, jobs).map((p) => [p.written, p.uses, p.exposed]), [['o/risky@v1', 1, true], ['o/often@v1', 2, false]])
})
test('something loose inside a fixed action is listed, but not inside a loose one', () => {
  const inside = (written) => [{ ...use('o/inner@v1', 'matches'), path: [written], action: written }]
  const fixed = `o/a@${sha}`
  assert.deepEqual(looseInside('me/app', [use(fixed, 'matches', { use: { inside: inside(fixed) } })]), [`${fixed} → o/inner@v1`])
  assert.deepEqual(looseInside('me/app', [use('o/a@v1', 'matches', { use: { inside: inside('o/a@v1') } })]), [])
})
test('a tag inside your own local action is yours to pin, and counts once', () => {
  const hidden = { ...use('o/inner@v1', 'matches'), path: ['./.github/actions/x'], action: 'Me/App/.github/actions/x@HEAD' }
  const own = () => use('me/app@HEAD', 'own', { use: { written: './.github/actions/x', kind: 'local action', repo: undefined, pin: undefined, inside: [hidden] } })
  assert.deepEqual(looseInside('me/app', [own(), own()]), [])
  assert.deepEqual(toPin('me/app', [own(), own()], []).map((p) => [p.written, p.uses, p.replacement]), [['o/inner@v1', 1, `o/inner@${sha} # v1.2.3`]])
  assert.equal(toPin('me/other', [own()], []).length, 0)
})
test('advice only where there is something to do', () => {
  for (const status of ['bad', 'moved', 'differs']) assert.ok(adviceFor(use('o/a@v1', status)), status)
  assert.equal(adviceFor(use('o/a@v1', 'differs', { verdict: { explained: true } })), undefined)
  assert.equal(adviceFor(use('o/a@v1', 'unwatched')), undefined)
})
test('each failure has its own message', () => {
  const titles = ['limit', 'not found', 'no workflows', 'unreachable'].map((reason) => messageFor(new CheckError(reason, 'x'), 'o/r').title)
  assert.equal(new Set([...titles, messageFor(new TypeError('x'), 'o/r').title]).size, 5)
  assert.match(messageFor(new CheckError('limit', 'x', { until: new Date() }), 'o/r').text, /after \d\d:\d\d/)
})
