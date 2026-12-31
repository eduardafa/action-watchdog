import { count, isYours } from './answer.js'
import { canChange } from './follow.js'
import { canWrite, usesSecrets } from './jobs.js'

const partsOf = (project, job) => job.actions.filter((part) => part.target && part.target.repo.toLowerCase() === project.toLowerCase())

export function projectsIn(repo, jobs) {
  const found = new Map()
  for (const job of jobs) {
    const names = new Map(job.actions.filter((part) => part.target && part.target.repo.toLowerCase() !== repo.toLowerCase()).map((part) => [part.target.repo.toLowerCase(), part.target.repo]))
    for (const [key, project] of names) {
      const seen = found.get(key) ?? { project, jobs: 0, hit: 0 }
      seen.jobs++
      if (partsOf(project, job).some(canChange)) seen.hit++
      found.set(key, seen)
    }
  }
  return [...found.values()].sort((a, b) => b.hit - a.hit || b.jobs - a.jobs || a.project.localeCompare(b.project))
}

export function attackOn(project, repo, jobs) {
  const using = jobs.flatMap((job) => {
    const parts = partsOf(project, job)
    if (!parts.length) return []
    const loose = parts.filter(canChange)
    return [{ job, hit: loose.length > 0, hitAfterPinning: loose.some((part) => !isYours(part, repo)) }]
  })
  return { project, using, hit: using.filter((u) => u.hit).map((u) => u.job), after: using.filter((u) => u.hitAfterPinning).map((u) => u.job) }
}

const listed = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0])

export function damage(jobs) {
  const could = [
    [jobs.filter(usesSecrets).length, 'leak secrets'],
    [jobs.filter((job) => job.oidc).length, 'sign in to other services'],
    [jobs.filter(canWrite).length, 'change this repository'],
  ].filter(([n]) => n)
  if (!could.length) return `We see no secrets or extra permissions in ${jobs.length === 1 ? 'it' : 'them'}.`
  if (jobs.length === 1) return `It could ${listed(could.map(([, what]) => what))}.`
  return `Of these, ${listed(could.map(([n, what]) => `${n === jobs.length ? (n === 2 ? 'both' : `all ${n.toLocaleString('en-US')}`) : n.toLocaleString('en-US')} could ${what}`))}.`
}

export function storyOf({ project, using, hit, after }) {
  const one = using.length === 1
  if (!hit.length) return {
    now: `No job would run the bad code. ${one ? 'The one job that uses' : `All ${using.length.toLocaleString('en-US')} jobs that use`} ${project} ${one ? 'names' : 'name'} an exact commit, and moving a tag can’t change that.`,
    other: `${one ? 'If it used a tag instead, it would be hit.' : 'If they used tags instead, all of them would be hit.'} ${damage(using.map((u) => u.job))}`,
  }
  const safe = using.length - hit.length
  return {
    now: `${count(hit.length, 'job')} in ${count(new Set(hit.map((job) => job.workflow)).size, 'workflow')} would run the bad code. ${damage(hit)}`,
    other: `${safe ? `${count(safe, 'other job')} ${safe === 1 ? 'uses' : 'use'} an exact commit and would be safe. ` : ''}${after.length
      ? `Pinning your own lines to full commits would leave ${count(after.length, 'job')} at risk, because other people’s actions or workflows use a tag of ${project}.`
      : 'With every one of your lines pinned to a full commit, no job would run it.'}`,
  }
}
