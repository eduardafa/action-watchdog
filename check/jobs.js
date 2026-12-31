import { isAlias, isMap, isScalar, isSeq } from './yaml/index.js'
import { openYaml } from './uses.js'

const LEVELS = ['read', 'write', 'none']
const CHANGES_NOTHING = ['id-token', 'copilot-requests']
const SECRET = /(?<![\w.-])secrets(?![\w-])(?:\s*\.\s*([\w-]+|\*)|\s*\[\s*(?:'([^']*)'\s*\])?)?/gi
const AUTOMATIC = 'GITHUB_TOKEN'

function* expressionsIn(text) {
  let from = 0
  for (;;) {
    const start = text.indexOf('${{', from)
    if (start < 0) return
    let quoted = false
    let end = start + 3
    while (end < text.length && (quoted || !text.startsWith('}}', end))) if (text[end++] === "'") quoted = !quoted
    if (end >= text.length) return
    yield text.slice(start + 3, end)
    from = end + 2
  }
}

const withoutPlainText = (expression) => expression.replace(/(\[\s*)?'[^']*'/g, (all, bracket) => (bracket ? all : "''"))

export function secretsIn(texts) {
  const names = new Set()
  let all = false
  let someUnknown = false
  for (const text of texts) {
    for (const expression of expressionsIn(text)) {
      for (const [found, dotted, bracketed] of withoutPlainText(expression).matchAll(SECRET)) {
        const name = dotted ?? bracketed
        if (name === '*' || (!name && !found.includes('['))) all = true
        else if (!name) someUnknown = true
        else if (name.toUpperCase() !== AUTOMATIC) names.add(name.toUpperCase())
      }
    }
  }
  return { names: [...names].sort(), all, someUnknown }
}

function textsUnder(start, target) {
  const texts = []
  const seen = new Set()
  const waiting = [start]
  while (waiting.length) {
    const raw = waiting.pop()
    const node = isAlias(raw) ? target(raw) : raw
    if (!node || seen.has(node)) continue
    seen.add(node)
    if (isScalar(node)) typeof node.value === 'string' && texts.push(node.value)
    else if (isMap(node)) for (const pair of node.items) waiting.push(pair.value)
    else if (isSeq(node)) waiting.push(...node.items)
  }
  return texts
}

export function findJobs(workflow, text) {
  const { problems, problem, root, target, get, textOf, lineOf } = openYaml({ workflow }, text)
  const jobs = isMap(root) ? get(root, 'jobs') : undefined
  if (!isMap(jobs)) return { jobs: [], problems: [] }
  problems.length = 0

  const permissionsOf = (map, owner) => {
    const written = get(map, 'permissions')
    if (written === undefined) return undefined
    const one = isScalar(written) ? written.value : undefined
    if (one === 'write-all') return { oidc: true, everything: true, writes: [] }
    if (one === 'read-all') return { oidc: false, writes: [] }
    const entries = isMap(written) ? written.items.map((pair) => [String(target(pair.key)?.value), target(pair.value)?.value]) : undefined
    if (!entries || entries.some(([, level]) => !LEVELS.includes(level))) {
      problem(`the permissions of ${owner} are written in a way we don't know`, lineOf(written))
      return { unknown: true, oidc: false, writes: [] }
    }
    const writes = entries.filter(([, level]) => level === 'write').map(([scope]) => scope)
    return { oidc: writes.includes('id-token'), writes: writes.filter((scope) => !CHANGES_NOTHING.includes(scope)).sort() }
  }

  const triggers = get(root, 'on')
  const events = isMap(triggers) ? triggers.items.map((pair) => target(pair.key)?.value) : isSeq(triggers) ? triggers.items.map((item) => target(item)?.value) : [triggers?.value]
  const forAll = permissionsOf(root, 'this workflow')
  const sharedTexts = textsUnder(get(root, 'env'), target)
  const found = jobs.items.flatMap((pair) => {
    const job = target(pair.value)
    if (!isMap(job)) return []
    const name = String(target(pair.key)?.value)
    const passed = get(job, 'secrets')
    const calls = textOf(job, 'uses')
    return [{
      workflow, job: name, line: lineOf(pair.key),
      permissions: permissionsOf(job, `job "${name}"`) ?? forAll,
      secrets: secretsIn([...sharedTexts, ...textsUnder(job, target)]),
      passesAllSecrets: isScalar(passed) && passed.value === 'inherit',
      ...(calls && { calls }),
      onlyCalled: events.length === 1 && events[0] === 'workflow_call',
      canBeCalled: events.includes('workflow_call'),
    }]
  })
  return { jobs: found, problems }
}

const OWN_WORKFLOW = /^[.$]\/\.github\/workflows\/([^/]+)$/

export function reachOf(jobs) {
  const callersOf = Map.groupBy(jobs.filter((job) => OWN_WORKFLOW.test(job.calls ?? '')), (job) => job.calls.match(OWN_WORKFLOW)[1])
  const jobsOf = Map.groupBy(jobs, (job) => job.workflow)
  const known = new Map()
  const passedTo = (workflow) => {
    if (known.has(workflow)) return known.get(workflow)
    const sets = new Set()
    const seen = new Set([workflow])
    for (const name of seen) {
      const [{ onlyCalled, canBeCalled }] = jobsOf.get(name)
      const callers = canBeCalled ? (callersOf.get(name) ?? []) : []
      if (!onlyCalled || !callers.length) sets.add(undefined)
      for (const caller of callers) {
        if (caller.permissions) sets.add({ ...caller.permissions, from: caller })
        else seen.add(caller.workflow)
      }
    }
    known.set(workflow, sets.size ? [...sets] : [undefined])
    return known.get(workflow)
  }
  return jobs.map((job) => {
    const sets = job.permissions ? [{ ...job.permissions, from: job }] : passedTo(job.workflow)
    const stated = sets.filter(Boolean)
    const granting = stated.filter((set) => set.from !== job && (set.oidc || set.everything || set.writes.length)).map((set) => ({ workflow: set.from.workflow, job: set.from.job }))
    return {
      ...job,
      oidc: stated.some((set) => set.oidc),
      writesEverything: stated.some((set) => set.everything),
      writes: [...new Set(stated.flatMap((set) => set.writes))].sort(),
      notStated: sets.includes(undefined) || stated.some((set) => set.unknown),
      ...(granting.length && { permissionsFrom: granting }),
    }
  })
}

export const usesSecrets = ({ secrets, passesAllSecrets }) => secrets.names.length > 0 || secrets.all || secrets.someUnknown || passesAllSecrets
export const canWrite = (job) => job.writesEverything || job.writes.length > 0
const rank = (job) => (job.oidc ? 8 : 0) + (usesSecrets(job) ? 4 : 0) + (canWrite(job) ? 2 : 0) + (job.notStated ? 1 : 0)

export function describe(job) {
  const { names, all, someUnknown } = job.secrets
  const lines = []
  if (job.oidc) lines.push('can request an OIDC token')
  if (job.writesEverything) lines.push('can change everything in this repository that a workflow can')
  else if (job.writes.length) lines.push(`can change this repository: ${job.writes.join(', ')}`)
  if (job.permissionsFrom) lines.push(`gets permissions from ${job.permissionsFrom.map((from) => `${from.workflow}, job "${from.job}"`).join(' and ')}`)
  if (job.passesAllSecrets) lines.push('passes all secrets to the workflow it calls')
  if (all) lines.push('can read all secrets at once')
  if (names.length) lines.push(`uses secrets: ${names.join(', ')}`)
  if (someUnknown) lines.push('uses a secret that is chosen while the job runs')
  if (job.notStated) lines.push(job.onlyCalled ? 'permissions not stated: they come from whoever calls this workflow' : 'permissions not stated: they come from a setting we can’t see')
  return lines
}

export function jobsWithActions(jobs, uses) {
  const byJob = Map.groupBy(uses, (use) => JSON.stringify([use.workflow, use.job]))
  return reachOf(jobs).map((job) => {
    const everything = (byJob.get(JSON.stringify([job.workflow, job.job])) ?? []).flatMap((use) => [use, ...use.inside])
    const outside = everything.filter((use) => use.verdict?.status !== 'own')
    return { ...job, actions: outside, reach: describe(job), exposed: job.oidc || usesSecrets(job) || canWrite(job) }
  }).sort((a, b) => Number(b.exposed && b.actions.length > 0) - Number(a.exposed && a.actions.length > 0) || rank(b) - rank(a) || b.actions.length - a.actions.length)
}
