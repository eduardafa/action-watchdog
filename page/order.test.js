import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PER_PAGE, SORTS, find, pageNumbers, pageOf, readAddress, writeAddress } from './order.js'

const rows = [{ name: 'b/two', stars: 5, used: 10 }, { name: 'A/one', stars: 50 }, { name: 'c/setup-node', stars: 5, used: 900 }, { name: 'actions/cache', used: 40 }].map((row, place) => ({ ...row, place }))
const names = (search, sort = 'attention') => find(rows, { search, sort }).map((r) => r.name)

test('each sort', () => {
  assert.deepEqual(names(''), ['b/two', 'A/one', 'c/setup-node', 'actions/cache'])
  assert.deepEqual(names('', 'used'), ['c/setup-node', 'actions/cache', 'b/two', 'A/one'], 'unknown goes last')
  assert.deepEqual(names('', 'stars'), ['A/one', 'b/two', 'c/setup-node', 'actions/cache'], 'ties go by name')
  assert.deepEqual(names('', 'name'), ['A/one', 'actions/cache', 'b/two', 'c/setup-node'])
  assert.deepEqual(names('', 'name-down'), names('', 'name').reverse())
})
test('search takes words in any order, and what people paste', () => {
  assert.deepEqual(names('node SETUP'), ['c/setup-node'])
  for (const pasted of ['- uses: actions/cache@v4', '"actions/cache"', 'actions/cache/save@v4', 'https://github.com/actions/cache']) assert.deepEqual(names(pasted), ['actions/cache'], pasted)
  assert.deepEqual(names('nothing'), [])
  assert.equal(names('  ').length, 4)
})
test('every row is on exactly one page', () => {
  const many = Array.from({ length: 2 * PER_PAGE + 3 }, (_, i) => i)
  const { pages } = pageOf(many, 1)
  assert.equal(pages, 3)
  assert.deepEqual([1, 2, 3].flatMap((page) => pageOf(many, page).rows), many)
  assert.deepEqual([pageOf(many, 3).first, pageOf(many, 3).last], [51, 53])
  assert.equal(pageOf(many, 99).current, 3)
  assert.deepEqual(pageOf([], 1), { rows: [], current: 1, pages: 1, first: 0, last: 0 })
})
test('page numbers skip the middle, but never just one page', () => {
  assert.deepEqual(pageNumbers(1, 1), [1])
  assert.deepEqual(pageNumbers(1, 41), [1, 2, undefined, 41])
  assert.deepEqual(pageNumbers(20, 41), [1, undefined, 19, 20, 21, undefined, 41])
  assert.deepEqual(pageNumbers(4, 41), [1, 2, 3, 4, 5, undefined, 41])
})
test('the address brings back the same view, and nonsense is ignored', () => {
  for (const state of [{ search: 'a/b c&d', sort: 'stars', page: 3 }, { search: '', sort: 'attention', page: 1 }]) assert.deepEqual(readAddress(writeAddress(state)), state)
  assert.equal(writeAddress({ search: ' ', sort: 'attention', page: 1 }), '')
  assert.deepEqual(readAddress('#sort=constructor&page=-2'), { search: '', sort: 'attention', page: 1 })
  assert.ok(Object.keys(SORTS).every((sort) => readAddress(`#sort=${sort}`).sort === sort))
})
