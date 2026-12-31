export const PER_PAGE = 25
export const SORTS = {
  attention: 'Needs attention first',
  used: 'Most used',
  stars: 'Most stars',
  name: 'Name, A to Z',
  'name-down': 'Name, Z to A',
}
export const FIRST_SORT = 'attention'

const byName = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
const most = (key) => (a, b) => (b[key] ?? -1) - (a[key] ?? -1) || byName(a, b)
const COMPARE = { attention: (a, b) => a.place - b.place, used: most('used'), stars: most('stars'), name: byName, 'name-down': (a, b) => byName(b, a) }

export function wordsOf(typed) {
  return typed.toLowerCase().replace(/^[\s-]*uses:/, '').replace(/^\s*(?:https?:\/\/)?(?:www\.)?github\.com\//, '').replace(/['"]/g, '').replace(/[@#].*$/, '').trim().split(/\s+/).filter(Boolean)
}

export function find(rows, { search, sort }) {
  const words = wordsOf(search)
  const fits = ({ name }) => words.every((word) => name.toLowerCase().includes(word) || word.startsWith(`${name.toLowerCase()}/`))
  return rows.filter(fits).sort(COMPARE[sort])
}

export function pageOf(rows, page) {
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE))
  const current = Math.min(Math.max(1, page), pages)
  const start = (current - 1) * PER_PAGE
  return { rows: rows.slice(start, start + PER_PAGE), current, pages, first: rows.length ? start + 1 : 0, last: Math.min(start + PER_PAGE, rows.length) }
}

export function pageNumbers(current, pages) {
  const wanted = [...new Set([1, current - 1, current, current + 1, pages])].filter((n) => n >= 1 && n <= pages)
  return wanted.flatMap((n, i) => {
    const skipped = i ? n - wanted[i - 1] - 1 : 0
    return skipped === 1 ? [n - 1, n] : skipped ? [undefined, n] : [n]
  })
}

export function readAddress(hash) {
  const values = new URLSearchParams(hash.replace(/^#/, ''))
  const sort = values.get('sort')
  const page = Number(values.get('page'))
  return { search: values.get('search') ?? '', sort: Object.hasOwn(SORTS, sort ?? '') ? sort : FIRST_SORT, page: Number.isInteger(page) && page > 0 ? page : 1 }
}

export function writeAddress({ search, sort, page }) {
  const values = new URLSearchParams()
  if (search.trim()) values.set('search', search.trim())
  if (sort !== FIRST_SORT) values.set('sort', sort)
  if (page > 1) values.set('page', page)
  return values.size ? `#${values}` : ''
}
