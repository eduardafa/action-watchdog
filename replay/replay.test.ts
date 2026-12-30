import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { replay } from './replay.ts'

test('the tj-actions attack is caught, exactly as the page says', async () => {
  const result = await replay()
  assert.deepEqual(result, JSON.parse(readFileSync(join(import.meta.dirname, 'result.json'), 'utf8')))
  assert.deepEqual(result.before, { alerts: 0, reviews: 0, normal: 0 })
  assert.ok(result.attack.alerts > 0)
  assert.equal(result.attack.alerts + result.attack.normal, result.tags)
})
