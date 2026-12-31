import { adviceFor, answerFor, count, countByStatus, distinct, everyPart, looseInside, messageFor, toPin, underReview } from './answer.js'
import { attackOn, projectsIn, storyOf } from './attack.js'
import { followUses } from './follow.js'
import { jobsWithActions } from './jobs.js'
import { loadWorkflows, parseRepo } from './load.js'
import { STATUS, judgeAll } from './verdict.js'

const RECORDS = new URL('../known/', import.meta.url)
const FIRST_SHOWN = 5
const MOST_SPREAD = 30
const TONE = { bad: 'bad', moved: 'bad', matches: 'good', release: 'seen', nothing: 'seen' }

const form = document.getElementById('check')
const box = document.getElementById('repo')
const mistake = document.getElementById('mistake')
const progress = document.getElementById('progress')
const result = document.getElementById('result')
const title = document.title
let latest = 0

function el(tag, more = {}, ...children) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(more)) if (value !== undefined) node.setAttribute(name, value)
  node.append(...children.flat().filter((child) => child !== undefined && child !== false && child !== ''))
  return node
}
const mono = (text) => el('span', { class: 'mono' }, text)
const toneOf = (part) => (part.verdict.status === 'differs' ? (underReview(part) ? 'look' : 'known') : (TONE[part.verdict.status] ?? 'none'))
const badge = (part) => el('span', { class: `status ${toneOf(part)}` }, part.verdict.label)
const locked = (part) => part.lock === 'locked' && ' (locked)'
const version = ({ name, verdict }) => verdict.version && !name.endsWith(`@${verdict.version}`) && el('span', { class: 'quiet' }, ` ${verdict.version}`)
const link = (address, text) => /^https:\/\//.test(address ?? '') && el('a', { href: address }, text)

function later(summary, build) {
  const details = el('details', {}, el('summary', {}, summary))
  details.addEventListener('toggle', () => details.append(build()), { once: true })
  return details
}

const actionLine = (part) => el('li', {}, badge(part), ' ', mono(part.name), locked(part), version(part), part.canChange && el('span', { class: 'quiet' }, ' not pinned'))

function firstThings(actions) {
  const serious = actions.filter((action) => adviceFor(action))
  return serious.length > 0 && el('section', {}, el('h3', {}, 'Look at these first'), serious.map((action) => el('article', { class: 'first' },
    el('p', {}, badge(action), ' ', mono(action.name), locked(action)),
    el('p', {}, `${action.verdict.detail} `, link(action.verdict.link, 'Read more')),
    el('p', {}, el('strong', {}, 'What to do: '), adviceFor(action)))))
}

function jobCard(job) {
  const actions = distinct(job.actions)
  const loose = actions.filter((action) => action.canChange).length
  const serious = actions.filter((action) => adviceFor(action))
  const summary = `Runs ${count(actions.length, 'outside action')}${loose ? `, ${loose} not pinned` : ''}`
  return el('article', { class: 'job' },
    el('h4', {}, mono(job.workflow), ', job ', mono(job.job)),
    job.reach.length > 0 && el('ul', { class: 'reach' }, job.reach.map((line) => el('li', {}, line))),
    serious.length > 0 && el('ul', { class: 'actions' }, serious.map(actionLine)),
    actions.length > 0 && later(summary, () => el('ul', { class: 'actions' }, actions.map(actionLine))))
}

function jobList(jobs) {
  const shown = jobs.slice(0, FIRST_SHOWN).map(jobCard)
  const more = jobs.slice(FIRST_SHOWN)
  return [...shown, more.length > 0 && later(`Show ${count(more.length, 'more job')}`, () => el('div', {}, more.map(jobCard)))]
}

function pinning(pins, loose, notCovered) {
  if (!pins.length && !loose.length && !notCovered.length) return false
  const line = (pin) => el('li', {}, el('p', {}, mono(pin.written), el('span', { class: 'quiet' }, ` used ${pin.uses === 1 ? 'once' : `${pin.uses.toLocaleString('en-US')} times`}${pin.exposed ? ', also in a job with something to lose' : ''}`)),
    pin.replacement ? el('code', {}, pin.replacement) : el('p', {}, pin.how))
  return el('section', {}, el('h3', {}, 'What can change without notice'),
    pins.length > 0 && [
      el('p', {}, `${count(pins.length, 'action')} ${pins.length === 1 ? 'is' : 'are'} named by a tag or branch, which can be moved to other code. A full commit can’t be moved. To pin them, use these lines instead:`),
      el('ul', { class: 'pins' }, pins.slice(0, FIRST_SHOWN).map(line)),
      pins.length > FIRST_SHOWN && later(`Show ${pins.length - FIRST_SHOWN} more`, () => el('ul', { class: 'pins' }, pins.slice(FIRST_SHOWN).map(line))),
    ],
    loose.length > 0 && later(`${count(loose.length, 'thing')} inside actions that look fixed`, () => el('div', {},
      el('p', {}, 'You can’t pin these yourself. Ask the project to do it, or use a lock file.'),
      el('ul', {}, loose.map((trail) => el('li', {}, mono(trail)))))),
    notCovered.length > 0 && el('p', {}, 'Your lock file doesn’t cover other workflows or container images, so pin those by hand.'))
}

function replayed(attack) {
  const { now, other } = storyOf(attack)
  const jobs = attack.hit
  return [
    el('p', { class: 'lead' }, el('strong', {}, now)),
    el('p', {}, other),
    jobs.length > 0 && el('ul', { class: 'spread hit' }, jobs.slice(0, MOST_SPREAD).map((job, index) => {
      const item = el('li', {}, mono(job.workflow), ', job ', mono(job.job), el('span', { class: 'fate' }, 'runs the bad code'))
      item.style.setProperty('--turn', index)
      return item
    })),
    jobs.length > MOST_SPREAD && el('p', { class: 'quiet' }, `And ${count(jobs.length - MOST_SPREAD, 'more job')}.`),
  ].filter(Boolean)
}

function replaySection(repo, jobs) {
  const projects = projectsIn(repo, jobs)
  if (!projects.length) return false
  const choice = el('select', { id: 'project' }, projects.map(({ project, jobs, hit }) => el('option', { value: project }, `${project} (${hit ? `${hit.toLocaleString('en-US')} of ${count(jobs, 'job')} at risk` : `${count(jobs, 'job')}, pinned`})`)))
  const outcome = el('div', { role: 'status' })
  const button = el('button', { type: 'button' }, 'Replay the attack')
  button.addEventListener('click', () => outcome.replaceChildren(...replayed(attackOn(choice.value, repo, jobs))))
  choice.addEventListener('change', () => outcome.replaceChildren())
  return el('section', { class: 'replay' }, el('h3', {}, 'What if one of these were attacked?'),
    el('p', {}, 'In March 2025, attackers moved every version of ', mono('tj-actions/changed-files'), ' to code that leaks secrets. Choose a project to see what the same attack on it would do here. This is a simulation: nothing is run or changed. ', el('a', { href: 'replay.html' }, 'About the real attacks')),
    el('label', { for: 'project' }, 'Project that gets attacked'),
    el('div', { class: 'choose' }, choice, button), outcome)
}

function allActions(actions) {
  return el('section', {}, el('h3', {}, 'Every outside action'), later(`Show all ${actions.length.toLocaleString('en-US')}`, () => el('ul', { class: 'pins' },
    actions.map((action) => el('li', {}, el('p', {}, badge(action), ' ', mono(action.name), locked(action), version(action)),
      el('p', { class: 'quiet' }, `${action.verdict.detail} `, link(action.verdict.link, 'Read more')))))))
}

const unread = (problems) => problems.length > 0 && el('section', {}, el('h3', {}, 'What we could not read, or looks wrong'),
  el('ul', {}, problems.map((p) => el('li', {}, (p.workflow ?? p.action) && [mono(`${p.workflow ?? p.action}${p.line ? `, line ${p.line}` : ''}`), ': '], p.what))))

function shareButton() {
  const button = el('button', { type: 'button', class: 'plain' }, 'Copy link to this result')
  const said = el('span', { role: 'status', class: 'quiet' })
  button.addEventListener('click', async () => {
    said.textContent = await navigator.clipboard.writeText(location.href).then(() => ' Copied', () => ' Copy it from the address bar instead')
  })
  return el('p', {}, button, said)
}

function headline(answer) {
  return el('h2', { class: `answer ${answer.tone}`, tabindex: '-1' }, answer.title)
}

function show(repo, found) {
  const { uses, jobs, problems, checked } = found
  const actions = distinct(everyPart(uses))
  const answer = answerFor(found)
  const risky = jobs.filter((job) => job.exposed && job.actions.length)
  const others = jobs.filter((job) => !risky.includes(job))
  const notCovered = everyPart(uses).filter((part) => part.lock === 'not covered')
  result.replaceChildren(...[
    el('p', { class: 'quiet about' }, 'Result for ', el('a', { href: `https://github.com/${repo}` }, repo)),
    headline(answer),
    el('p', { class: 'lead' }, answer.text),
    actions.length > 0 && el('ul', { class: 'counts' }, countByStatus(actions).map(({ status, label, number }) => el('li', {}, el('span', { class: `status ${status === 'differs' ? 'known' : (TONE[status] ?? 'none')}` }, label), ' ', el('strong', {}, number.toLocaleString('en-US'))))),
    shareButton(),
    checked && el('p', { class: 'quiet' }, `Our records are from ${new Date(checked).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC.`),
    firstThings(actions),
    risky.length > 0 && el('section', {}, el('h3', {}, 'Jobs with something to lose'),
      el('p', {}, `${count(risky.length, 'job')} of ${jobs.length.toLocaleString('en-US')} can use secrets, change the repository or sign in elsewhere, and also ${risky.length === 1 ? 'runs' : 'run'} outside actions. An action can do whatever its job can. An OIDC token lets a job sign in to services like npm or AWS.`),
      jobList(risky)),
    pinning(toPin(repo, uses, jobs), looseInside(repo, uses), notCovered),
    replaySection(repo, jobs),
    actions.length > 0 && allActions(actions),
    others.length > 0 && el('section', {}, el('h3', {}, 'Other jobs'), later(`Show ${count(others.length, 'job')}`, () => el('div', {}, others.map(jobCard)))),
    unread(problems),
  ].filter(Boolean))
}

function showError(error, repo) {
  const { title, text } = messageFor(error, repo)
  result.replaceChildren(headline({ tone: 'look', title }), el('p', { class: 'lead' }, text))
}

async function check(repo) {
  const mine = ++latest
  const say = (text) => mine === latest && (progress.textContent = text)
  result.replaceChildren()
  document.title = `${repo} · Action Watchdog`
  let finish
  try {
    say(`Reading the workflows of ${repo}…`)
    const loaded = await loadWorkflows(repo)
    say(`Opening the actions used in ${count(loaded.files, 'workflow file')}…`)
    const followed = await followUses(loaded)
    say('Comparing them with our records…')
    const { uses, checked } = await judgeAll(repo, followed.uses, RECORDS)
    const found = { uses, checked, problems: followed.problems, jobs: jobsWithActions(loaded.jobs, uses) }
    finish = () => show(repo, found)
  } catch (error) {
    if (!error?.reason) console.error(error)
    finish = () => showError(error, repo)
  }
  if (mine !== latest) return
  finish()
  progress.textContent = ''
  result.querySelector('h2').focus({ preventScroll: true })
}

function complain(text) {
  mistake.textContent = text
  mistake.hidden = !text
  box.setAttribute('aria-invalid', String(Boolean(text)))
}

function fromAddress() {
  let typed = location.hash.slice(1)
  try {
    typed = decodeURIComponent(typed)
  } catch {}
  latest++
  progress.textContent = ''
  result.replaceChildren()
  document.title = title
  complain('')
  if (!typed) return
  box.value = typed
  const repo = parseRepo(typed)
  if (repo) check(repo)
  else {
    complain('Type it like owner/name, or paste the repository’s GitHub address.')
    box.focus()
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const typed = box.value.trim()
  if (!typed) {
    complain('Type a repository first, like cli/cli.')
    box.focus()
    return
  }
  const wanted = `#${encodeURI(parseRepo(typed) ?? typed)}`
  if (location.hash === wanted) fromAddress()
  else location.hash = wanted
})
addEventListener('hashchange', fromAddress)
fromAddress()
