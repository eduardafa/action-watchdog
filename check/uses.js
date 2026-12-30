import { LineCounter, isAlias, isMap, isScalar, isSeq, parseDocument, visit } from './yaml/index.js'

export const MOST_STEPS = 20_000
const COMMIT = /^[0-9a-f]{40}$/i
const EXACT_VERSION = /^v?\d+\.\d+\.\d+(?:[-+.].*)?$/
const SHORT_VERSION = /^v?\d+(?:\.\d+)?$/
const REMOTE = /^([\w.-]+\/[\w.-]+)((?:\/[^@\s]+)?)@(\S+)$/
const IMAGE_DIGEST = /@sha256:[0-9a-f]{64}$/i
const CHECKOUT = 'actions/checkout'
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/i
const FREE_FORM = new Set(['with', 'env', 'inputs', 'outputs', 'secrets', 'matrix'])

export function pinOf(ref) {
  if (COMMIT.test(ref)) return 'commit'
  if (EXACT_VERSION.test(ref)) return 'exact version'
  if (SHORT_VERSION.test(ref)) return 'short version'
  return 'branch or named tag'
}

export function parseUses(text) {
  if (text.includes('${{')) return undefined
  if (text.startsWith('docker://')) {
    const image = text.slice('docker://'.length)
    return image && !/\s/.test(image) ? { kind: 'image', image, pin: IMAGE_DIGEST.test(image) ? 'digest' : 'image tag' } : undefined
  }
  const climbs = text.split('@')[0].split('/').includes('..')
  if (climbs) return undefined
  const local = text.match(/^(\.(?=\/|$)|\$(?=\/))\/?(\S*)$/)
  if (local) {
    const [, start, rest] = local
    const sameCommit = start === '$'
    if (sameCommit && rest.includes('@')) return undefined
    const path = rest.replace(/\/+$/, '')
    return { kind: WORKFLOW_FILE.test(path) ? 'local workflow' : 'local action', path, sameCommit }
  }
  const [, repo, slashPath, ref] = text.match(REMOTE) ?? []
  if (!repo) return undefined
  const path = slashPath.replace(/^\/+|\/+$/g, '')
  return { kind: WORKFLOW_FILE.test(path) ? 'workflow' : 'action', repo, path, ref, pin: pinOf(ref) }
}

export function openYaml(where, text) {
  const lines = new LineCounter()
  const uses = []
  const problems = []
  const problem = (what, line) => problems.push({ ...where, what, ...(line && { line }) })
  let doc
  try {
    doc = parseDocument(text, { lineCounter: lines, prettyErrors: false })
  } catch {
    problem('this file could not be read as YAML')
    return { uses, problems, problem }
  }
  const lineOf = (node) => (node?.range ? lines.linePos(node.range[0]).line : undefined)
  if (doc.errors.length) problem('this file has a YAML mistake, so some of it may be missing here', lines.linePos(doc.errors[0].pos[0]).line)

  const target = (node) => (isAlias(node) ? node.resolve(doc) : node)
  const pairOf = (map, name) => map.items.find((pair) => target(pair.key)?.value === name)
  const get = (map, name) => target(pairOf(map, name)?.value)
  const textOf = (map, name) => {
    const value = isMap(map) ? get(map, name) : undefined
    return isScalar(value) && value.value !== null ? String(value.value).trim() : undefined
  }
  const understood = new Set()
  let stepsSeen = 0

  const record = (map, owner, more) => {
    const pair = pairOf(map, 'uses')
    if (!pair) return
    understood.add(pair)
    const value = target(pair.value)
    const written = isScalar(value) && typeof value.value === 'string' ? value.value.trim() : undefined
    const parsed = written && parseUses(written)
    const expected = more.step === undefined ? ['workflow', 'local workflow'] : ['action', 'local action', 'image']
    if (!parsed || !expected.includes(parsed.kind)) {
      problem(`${owner} has a "uses" we can't read: ${written ?? 'not a line of text'}`, lineOf(pair.key))
      return
    }
    const inputs = get(map, 'with')
    const checkout = parsed.repo?.toLowerCase() === CHECKOUT && { repository: textOf(inputs, 'repository'), ref: textOf(inputs, 'ref'), path: textOf(inputs, 'path') }
    uses.push({ ...where, ...more, line: lineOf(pair.key), written, ...parsed, ...(checkout && { checkout }) })
  }

  const readSteps = (steps, owner, more) => {
    for (const [index, item] of steps.items.entries()) {
      const step = target(item)
      const together = isMap(step) ? get(step, 'parallel') : undefined
      for (const part of isSeq(together) ? [item, ...together.items] : [item]) {
        if (++stepsSeen > MOST_STEPS) {
          problem(`only the first ${MOST_STEPS} steps were read`)
          return false
        }
        if (isMap(target(part))) record(target(part), owner, { ...more, step: index + 1 })
        else problem(`step ${index + 1} of ${owner} is not written as a step`, lineOf(part))
      }
    }
    return true
  }

  const reportUnknownPlaces = () => {
    if (stepsSeen > MOST_STEPS) return
    visit(doc, {
      Pair(_, pair) {
        const key = target(pair.key)?.value
        if (FREE_FORM.has(key)) return visit.SKIP
        if (key === 'uses' && !understood.has(pair)) problem('there is a "uses" in a place we don\'t know', lineOf(pair.key))
      },
    })
  }

  return { uses, problems, problem, root: target(doc.contents), target, get, textOf, lineOf, record, readSteps, reportUnknownPlaces }
}

export function findUses(workflow, text) {
  const { uses, problems, problem, root, target, get, lineOf, record, readSteps, reportUnknownPlaces } = openYaml({ workflow }, text)
  const jobs = isMap(root) ? get(root, 'jobs') : undefined
  if (!isMap(jobs)) {
    problem('this file has no jobs')
    return { uses, problems }
  }
  for (const pair of jobs.items) {
    const name = String(target(pair.key)?.value)
    const owner = `job "${name}"`
    const job = target(pair.value)
    if (!isMap(job)) {
      problem(`${owner} is not written as a job`, lineOf(pair.key))
      continue
    }
    record(job, owner, { job: name })
    const steps = get(job, 'steps')
    if (!isSeq(steps)) {
      if (steps) problem(`the steps of ${owner} are not a list`, lineOf(pair.key))
      continue
    }
    if (!readSteps(steps, owner, { job: name })) break
  }
  reportUnknownPlaces()
  return { uses, problems }
}

export function findUsesInAction(action, text) {
  const { uses, problems, problem, root, get, textOf, lineOf, readSteps, reportUnknownPlaces } = openYaml({ action }, text)
  const runs = isMap(root) ? get(root, 'runs') : undefined
  const using = textOf(runs, 'using')?.toLowerCase()
  let readyMadeImage = false
  if (using === 'composite') {
    const steps = get(runs, 'steps')
    if (isSeq(steps)) readSteps(steps, 'this action', {})
    else problem('the steps of this action are not a list')
  } else if (using === 'docker') {
    const image = textOf(runs, 'image')
    if (!image) problem('this action does not say which image it runs')
    else if (/^docker:/i.test(image)) {
      readyMadeImage = true
      const written = image.replace(/^docker:/i, 'docker:')
      const parsed = parseUses(written)
      if (parsed) uses.push({ action, line: lineOf(get(runs, 'image')), written, ...parsed })
      else problem(`this action runs an image we can't read: ${image}`)
    }
  } else if (!/^node\d+$/.test(using ?? '') && !textOf(runs, 'plugin')) problem(`this action runs in a way we don't know: ${using ?? 'it does not say how'}`)
  reportUnknownPlaces()
  return { using: using ?? (textOf(runs, 'plugin') && 'built into GitHub'), ...(readyMadeImage && { readyMadeImage }), uses, problems }
}
