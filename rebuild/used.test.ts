import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shareAnswered, stillToRebuild } from './used.ts'

const sha = (c: string) => c.repeat(40)
const used = (name: string, more = {}) => ({ name, commit: sha('a'), version: 'v1.0.0', status: 'release', usedBy: ['x/y'], ...more })
const known = (more = {}) => ({ used: [used('o/r')], watched: ['o/r', 'Big/Name'], renamed: { 'Big/Name': 'new/name' }, past: [], hasResult: () => false, ...more })

test('only known releases without a result are rebuilt', () => {
  assert.deepEqual(stillToRebuild(known()), [{ name: 'o/r', tag: 'v1.0.0', sha: sha('a') }])
  assert.deepEqual(stillToRebuild(known({ hasResult: () => true })), [])
  assert.deepEqual(stillToRebuild(known({ past: [{ name: 'o/r', sha: sha('a'), verdict: 'build failed' }] as any })), [])
  assert.equal(stillToRebuild(known({ past: [{ name: 'o/r', sha: sha('b'), verdict: 'exact match' }] as any })).length, 1, 'another commit')
  for (const more of [{ status: 'unrecognised' }, { version: undefined }, { name: 'not/watched' }]) assert.deepEqual(stillToRebuild(known({ used: [used('o/r', more)] })), [])
})
test('results are saved under the name we watch', () => {
  assert.deepEqual(stillToRebuild(known({ used: [used('O/R/sub'), used('NEW/name')] })).map((r) => r.name), ['o/r/sub', 'Big/Name'])
})
test('the share counts versions and uses apart', () => {
  const share = shareAnswered([used('o/r', { usedBy: ['a', 'b', 'c'] }), used('o/s')], (name) => name === 'o/r')
  assert.deepEqual([share.versions, share.uses], [0.5, 0.75])
})
