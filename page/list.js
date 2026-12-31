import { find, pageNumbers, pageOf, readAddress, writeAddress } from './order.js'

const box = document.getElementById('q')
const choice = document.getElementById('sort')
const table = document.getElementById('list')
const body = table.tBodies[0]
const shown = document.getElementById('shown')
const pager = document.getElementById('pager')
const numbers = document.getElementById('numbers')
const jump = document.getElementById('jump')
const wanted = document.getElementById('to')
const empty = document.getElementById('empty')
const number = (text) => (text ? Number(text) : undefined)
const rows = [...body.rows].map((row, place) => ({ row, place, name: row.cells[0].textContent, stars: number(row.dataset.stars), used: number(row.dataset.used) }))
let state = readAddress(location.hash)

function button(text, page, more = {}) {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = 'plain'
  node.textContent = text
  node.disabled = page === undefined
  for (const [name, value] of Object.entries(more)) node.setAttribute(name, value)
  node.addEventListener('click', () => go({ page }, true))
  return node
}

function gap() {
  const node = document.createElement('span')
  node.textContent = '…'
  return node
}

function draw() {
  const found = find(rows, state)
  const { rows: visible, current, pages, first, last } = pageOf(found, state.page)
  state.page = current
  const showing = new Set(visible)
  for (const item of rows) item.row.hidden = !showing.has(item)
  body.append(...visible.map(({ row }) => row))
  table.hidden = !found.length
  empty.hidden = found.length > 0
  const total = found.length.toLocaleString('en-US')
  shown.textContent = !found.length ? 'No projects found' : pages === 1 ? `${total} ${found.length === 1 ? 'project' : 'projects'}` : `${first.toLocaleString('en-US')} to ${last.toLocaleString('en-US')} of ${total} projects`
  pager.hidden = pages === 1
  wanted.max = pages
  wanted.value = ''
  numbers.replaceChildren(
    button('Previous', current > 1 ? current - 1 : undefined),
    ...pageNumbers(current, pages).map((n) => (n ? button(String(n), n, { 'aria-label': `Page ${n}`, ...(n === current && { 'aria-current': 'page' }) }) : gap())),
    button('Next', current < pages ? current + 1 : undefined),
  )
}

function go(change, toTop) {
  state = { ...state, page: 1, ...change }
  draw()
  const address = `${location.pathname}${writeAddress(state)}`
  if ('search' in change) history.replaceState(null, '', address)
  else history.pushState(null, '', address)
  if (toTop) {
    shown.focus({ preventScroll: true })
    shown.scrollIntoView()
  }
}

function fromAddress() {
  state = readAddress(location.hash)
  box.value = state.search
  choice.value = state.sort
  draw()
}

box.addEventListener('input', () => go({ search: box.value }))
choice.addEventListener('change', () => go({ sort: choice.value }))
jump.addEventListener('submit', (event) => {
  event.preventDefault()
  if (wanted.value) go({ page: Math.trunc(Number(wanted.value)) }, true)
  else wanted.focus()
})
addEventListener('popstate', fromAddress)
fromAddress()
