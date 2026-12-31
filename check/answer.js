import { canChange } from './follow.js'
import { STATUS } from './verdict.js'

const RELEASED = ['matches', 'release', 'nothing']
const ORDER = Object.keys(STATUS)

export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
export const underReview = ({ verdict }) => verdict.status === 'differs' && !verdict.explained
const theOther = (n) => (n === 1 ? 'the other one' : `the other ${n.toLocaleString('en-US')}`)
const isReleased = ({ verdict }) => RELEASED.includes(verdict.status) || Boolean(verdict.explained)
const folderOf = (path) => (path ? `/${path}` : '')
const jobKey = ({ workflow, job }) => JSON.stringify([workflow, job])

export function nameOf({ written, target }) {
  return target && /^[.$]/.test(written) ? `${target.repo}${folderOf(target.path)}@${target.ref}` : written
}

export function distinct(parts) {
  const found = new Map()
  for (const part of parts) {
    const { target, written, verdict } = part
    if (verdict.status === 'own') continue
    const key = JSON.stringify([target ? `${target.repo.toLowerCase()}/${target.path}@${target.ref}` : written, verdict.status])
    const seen = found.get(key)
    if (seen) seen.canChange ||= canChange(part)
    else found.set(key, { ...part, name: nameOf(part), canChange: canChange(part) })
  }
  return [...found.values()].sort((a, b) => ORDER.indexOf(a.verdict.status) - ORDER.indexOf(b.verdict.status) || a.name.localeCompare(b.name))
}

export const everyPart = (uses) => uses.flatMap((use) => [use, ...use.inside])

export function answerFor({ uses, problems, checked }) {
  const actions = distinct(everyPart(uses))
  const all = actions.length
  const having = (test) => actions.filter(test).length
  const bad = having((a) => a.verdict.status === 'bad')
  const moved = having((a) => a.verdict.status === 'moved')
  const reviewing = having(underReview)
  const released = having(isReleased)
  const unknown = all - bad - moved - reviewing - released
  const partly = problems.length ? ' Some things could not be read, so this answer is not complete.' : ''

  if (!all) return problems.length
    ? { tone: 'look', title: 'We found no outside actions, but could not read everything', text: 'What we could not read is listed below.' }
    : { tone: 'good', title: 'These workflows run no outside actions', text: 'There is nothing here for us to check.' }
  if (!checked) return { tone: 'look', title: 'We can’t answer right now', text: `Our records did not load, so we could not check the ${count(all, 'outside action')} we found. Try again in a moment.` }

  const rest = [
    bad > 0 && moved > 0 && `${count(moved, 'action')} ${moved === 1 ? 'uses' : 'use'} a version that moved after release.`,
    bad + moved > 0 && reviewing > 0 && `${count(reviewing, 'action')} did not match ${reviewing === 1 ? 'its' : 'their'} source.`,
    released && `${count(released, 'action')} ${released === 1 ? 'is a release' : 'are releases'} we know.`,
    unknown && `We can’t answer for ${released || bad || moved || reviewing ? theOther(unknown) : count(unknown, 'action')}.`,
  ].filter(Boolean).join(' ')
  if (bad) return { tone: 'bad', title: `${count(bad, 'action')} here ${bad === 1 ? 'comes' : 'come'} from a known attack`, text: `${rest}${partly}`.trim() }
  if (moved) return { tone: 'bad', title: `${count(moved, 'action')} here ${moved === 1 ? 'uses' : 'use'} a version that moved after release`, text: `That can be an innocent correction, so look before you worry. ${rest}${partly}`.trim() }
  if (reviewing) return { tone: 'look', title: `${count(reviewing, 'action')} here did not match ${reviewing === 1 ? 'its' : 'their'} source when we rebuilt ${reviewing === 1 ? 'it' : 'them'}`, text: `Different tool versions are the usual cause, and nobody has looked at ${reviewing === 1 ? 'it' : 'them'} yet. ${rest}${partly}`.trim() }
  if (!unknown) return { tone: partly ? 'look' : 'good', title: all === 1 ? 'The one outside action here is a release we know' : `${all === 2 ? 'Both' : `All ${all.toLocaleString('en-US')}`} outside actions here are releases we know`, text: `None has moved since we started watching it, and none is from an attack we know.${partly}` }
  if (!released) return { tone: 'look', title: `We can’t answer for ${all === 1 ? 'the one outside action' : `any of the ${all.toLocaleString('en-US')} outside actions`} here`, text: `That says nothing good or bad about ${all === 1 ? 'it' : 'them'}.${partly}` }
  return { tone: 'none', title: `${released.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} outside actions here are releases we know`, text: `We can’t answer for ${theOther(unknown)}, which says nothing good or bad about ${unknown === 1 ? 'it' : 'them'}. We found no known attack and no moved version.${partly}` }
}

export function countByStatus(actions) {
  const groups = Map.groupBy(actions, (a) => a.verdict.status)
  return ORDER.filter((status) => groups.has(status)).map((status) => ({ status, label: STATUS[status], number: groups.get(status).length }))
}

export function adviceFor(action) {
  const { status, explained } = action.verdict
  if (status === 'bad') return 'Stop using it, and replace every secret its jobs could reach.'
  if (status === 'moved') return 'Compare the old and new code before you run it again, then pin the commit you trust.'
  if (status === 'differs' && !explained) return 'Nothing to do yet. If the job handles secrets, you may want a version that matches.'
  return undefined
}

function pinFor({ target, verdict, kind }) {
  if (kind === 'image') return { how: 'Add the image’s @sha256: digest.' }
  const known = isReleased({ verdict }) && verdict.sha && verdict.version
  return known ? { replacement: `${target.repo}${folderOf(target.path)}@${verdict.sha} # ${verdict.version}` } : { how: 'We don’t know which release this is. Pick one from the project, and use its full commit.' }
}

export function isYours(part, repo) {
  if (!part.path || !Array.isArray(part.path)) return true
  const file = (part.action ?? part.workflow).toLowerCase()
  return file.endsWith('@head') && [`${repo.toLowerCase()}/`, `${repo.toLowerCase()}@`].some((start) => file.startsWith(start))
}

export function toPin(repo, uses, jobs) {
  const exposed = new Set(jobs.filter((job) => job.exposed).map(jobKey))
  const places = uses.flatMap((use) => [use, ...use.inside.filter((part) => isYours(part, repo))].map((part) => ({ part, exposed: exposed.has(jobKey(use)), place: JSON.stringify([part.action ?? part.workflow, part.line]) })))
  const open = places.filter(({ part }) => canChange(part) && part.repo?.toLowerCase() !== repo.toLowerCase() && !['bad', 'moved'].includes(part.verdict.status))
  return [...Map.groupBy(open, ({ part }) => part.written).values()]
    .map((same) => ({ written: same[0].part.written, uses: new Set(same.map(({ place }) => place)).size, exposed: same.some((use) => use.exposed), ...pinFor(same[0].part) }))
    .sort((a, b) => b.exposed - a.exposed || b.uses - a.uses || a.written.localeCompare(b.written))
}

export function looseInside(repo, uses) {
  const found = uses.filter((use) => !canChange(use)).flatMap((use) => use.inside.filter((part) => canChange(part) && !isYours(part, repo)).map((part) => [...part.path, part.written].join(' → ')))
  return [...new Set(found)].sort()
}

export function messageFor(error, repo) {
  const reason = error?.reason
  if (reason === 'limit') return { title: 'GitHub is limiting requests from your network', text: `It allows 60 an hour without signing in. ${error.until ? `Try again after ${error.until.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : 'Try again in a while.'}` }
  if (reason === 'not found') return { title: `We can’t find ${repo}`, text: 'Check the spelling. If the repository is private, we can’t see it: this page only reads public ones.' }
  if (reason === 'no workflows') return { title: `${repo} has no workflows`, text: 'It doesn’t use GitHub Actions, so there is nothing to check.' }
  if (reason === 'unreachable') return { title: 'GitHub did not answer', text: 'Check your connection, then try again in a moment.' }
  return { title: 'Something went wrong on our side', text: 'This is a mistake in our page, not in your repository.' }
}
