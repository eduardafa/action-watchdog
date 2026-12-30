import { isMap, isScalar, isSeq, parseDocument } from './yaml/index.js'

export const LOCK_FILE = '.github/workflows/actions.lock'
const KNOWN_FORMATS = ['v0.0.2', 'v0.0.3']
const PIN = /^([^/@:\s]+\/[^/@:\s]+)@([^:\s]+)$/
const COMMIT = /^sha1-([0-9a-f]{40})$/i
const FULL_LENGTH = /^[0-9a-f]{40}$/i

const keyOf = (repo, ref) => `${repo.toLowerCase()}@${FULL_LENGTH.test(ref) ? ref.toLowerCase() : ref}`

class LockError extends Error {}
const refuse = (why) => {
  throw new LockError(why)
}

function readPin(node) {
  const [, repo, ref] = (isScalar(node) && String(node.value).match(PIN)) || refuse('it names an action in a way we don’t know')
  return { key: keyOf(repo, ref), ref }
}

function readPins(list) {
  if (!list || (isScalar(list) && list.value === null)) return []
  if (!isSeq(list)) refuse('a list of actions is missing')
  return list.items.map((item) => readPin(item).key)
}

function pairsOf(root, name) {
  const section = root.get(name, true)
  if (!section || (isScalar(section) && section.value === null)) return []
  return isMap(section) ? section.items : refuse(`its "${name}" part is not written as expected`)
}

function readDependency({ key: name, value }) {
  const { key, ref } = readPin(name)
  const commit = isMap(value) && String(value.get('commit')).match(COMMIT)?.[1].toLowerCase()
  if (!commit) refuse(`it has no commit for ${name.value}`)
  if (FULL_LENGTH.test(ref) && ref.toLowerCase() !== commit) refuse(`it names two different commits for ${name.value}`)
  return [key, { commit, uses: readPins(value.get('uses', true)) }]
}

function read(text) {
  const doc = parseDocument(text, { prettyErrors: false })
  if (doc.errors.length || !isMap(doc.contents)) refuse('it has a YAML mistake')
  const root = doc.contents
  const format = root.get('version')
  if (!KNOWN_FORMATS.includes(format)) refuse(format ? `it uses format ${format}, which we don’t know` : 'it does not say which format it uses')

  const dependencies = new Map()
  for (const [key, dependency] of pairsOf(root, 'dependencies').map(readDependency)) {
    if (dependencies.has(key) && dependencies.get(key).commit !== dependency.commit) refuse(`it names two different commits for ${key}`)
    dependencies.set(key, dependency)
  }
  const reachable = (pins) => {
    const commits = new Map()
    const waiting = new Set(pins)
    for (const key of waiting) {
      const dependency = dependencies.get(key)
      if (!dependency) continue
      commits.set(key, dependency.commit)
      for (const inner of dependency.uses) waiting.add(inner)
    }
    return commits
  }
  return new Map(pairsOf(root, 'workflows').map(({ key, value }) => [String(key.value), reachable(readPins(value))]))
}

export function readLock(text) {
  try {
    return { workflows: read(text) }
  } catch (error) {
    if (!(error instanceof LockError)) throw error
    return { workflows: new Map(), problem: error.message }
  }
}

export const lockedCommit = (commits, { repo, ref }) => commits.get(keyOf(repo, ref))
