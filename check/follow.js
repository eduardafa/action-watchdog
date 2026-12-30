import { CheckError, commitOfTagRecord, download } from './load.js'
import { LOCK_FILE, lockedCommit, readLock } from './lock.js'
import { findUses, findUsesInAction } from './uses.js'

export const MOST_LEVELS = 10
export const MOST_OPENED = 1000
export const MOST_TAG_RECORDS = 10
const AT_ONCE = 6
const FULL_LENGTH = /^[0-9a-f]{40}$/i
const WORKFLOWS = '.github/workflows/'
const OWN_REPO = /^\$\{\{\s*github\.repository\s*\}\}$/
const REPO = /^[\w.-]+\/[\w.-]+$/

const isDecidedLater = (text) => text?.includes('${{')
const cleanPath = (path = '') => path.replace(/^(?:\.\/+)+|^\.$|\/+$/g, '')
const nameOf = ({ repo, path, ref }) => `${repo}${path && `/${path}`}@${ref}`
const keyOf = ({ repo, path, ref }) => `${repo.toLowerCase()}/${path}@${ref}`

export const canChange = ({ pin, lock }) => lock !== 'locked' && pin !== undefined && pin !== 'commit' && pin !== 'digest'

function takeTurns(most) {
  let free = most
  const waiting = []
  return async (work) => {
    if (free) free--
    else await new Promise((resolve) => waiting.push(resolve))
    try {
      return await work()
    } finally {
      if (waiting.length) waiting.shift()()
      else free++
    }
  }
}

function folderOf(checkout, visited) {
  const { repository, ref } = checkout
  const folder = cleanPath(checkout.path)
  const own = !repository || OWN_REPO.test(repository) || repository.toLowerCase() === visited.toLowerCase()
  if (!own && !REPO.test(repository)) return { folder, unsure: 'which repository it comes from is decided while the job runs' }
  const source = { folder, repo: own ? visited : repository, ref: ref || 'HEAD' }
  return isDecidedLater(ref) ? { ...source, ref: 'HEAD', unsure: 'its version is decided while the job runs' } : source
}

function onTheMachine(path, folders, visited) {
  const holding = folders.filter(({ folder }) => !folder || path === folder || path.startsWith(`${folder}/`))
  if (!holding.length) return { target: { repo: visited, ref: 'HEAD', path }, unsure: 'we did not see the code being checked out before it' }
  const { folder } = holding.reduce((deepest, next) => (next.folder.length > deepest.folder.length ? next : deepest))
  const same = holding.filter((h) => h.folder === folder)
  const last = same.at(-1)
  const differs = same.some((h) => h.repo !== last.repo || h.ref !== last.ref)
  const unsure = last.unsure ?? (differs ? 'more than one version of the code is checked out in the same place' : undefined)
  const target = last.repo && { repo: last.repo, ref: last.ref, path: folder ? path.slice(folder.length + 1) : path }
  return { target, unsure }
}

function resolve(use, file, folders, visited) {
  if (use.kind === 'image') return {}
  if (use.repo) return { target: { repo: use.repo, ref: use.ref, path: use.path } }
  if (use.sameCommit || use.kind === 'local workflow') return { target: { repo: file.repo, ref: file.ref, path: use.path } }
  return onTheMachine(use.path, folders, visited)
}

function applyLock(found, pins, foundInGuess) {
  if (!pins) return found
  const { use, target } = found
  if (use.kind !== 'action') return canChange(use) ? { ...found, lock: 'not covered' } : found
  const commit = lockedCommit(pins.commits, use)
  if (commit) return { ...found, target: { ...target, ref: commit }, lock: 'locked' }
  return foundInGuess ? found : { ...found, lock: 'missing' }
}

function resolveAll(uses, { file, folders: inherited, pins, foundInGuess }, visited) {
  const byJob = new Map()
  return uses.map((use) => {
    const folders = byJob.get(use.job) ?? inherited
    if (use.checkout) byJob.set(use.job, [...folders, folderOf(use.checkout, visited)])
    return { pins, ...applyLock({ use, folders, ...resolve(use, file, folders, visited) }, pins, foundInGuess) }
  })
}

function opener(visited, hasLock) {
  const inTurn = takeTurns(AT_ONCE)
  const files = new Map()
  const tagRecords = new Map()
  const locks = new Map()
  let stopped

  const get = async (repo, ref, path) => {
    if (stopped) return { missing: stopped }
    try {
      return await download(repo, ref, path)
    } catch (error) {
      if (!(error instanceof CheckError)) throw error
      if (error.reason === 'limit') stopped = error.message
      return { missing: error.message }
    }
  }

  const firstOf = async ({ repo, ref }, paths) => {
    for (const path of paths) {
      const answer = await inTurn(() => get(repo, ref, path))
      if (!answer.notFound) return { ...answer, path }
    }
    return { missing: repo === visited ? 'it is not in this repository, but a step may create it while the job runs' : 'the project, version or file is gone, or it is private', notFound: true }
  }

  const commitBehind = ({ repo, ref }) => {
    const key = `${repo.toLowerCase()}@${ref}`
    if (!tagRecords.has(key)) {
      if (tagRecords.size >= MOST_TAG_RECORDS) return { unknown: true }
      tagRecords.set(key, commitOfTagRecord(repo, ref).then((commit) => ({ commit }), (error) => {
        if (error instanceof CheckError) return { unknown: true }
        throw error
      }))
    }
    return tagRecords.get(key)
  }

  const find = async (file, paths) => {
    const answer = await firstOf(file, paths)
    if (!answer.notFound || !FULL_LENGTH.test(file.ref)) return answer
    const { commit, unknown } = await commitBehind(file)
    if (unknown) return { missing: 'GitHub could not tell us which commit this version is' }
    return commit ? { ...(await firstOf({ ...file, ref: commit }, paths)), commit } : answer
  }

  const read = async (file) => {
    const name = nameOf(file)
    const isWorkflow = file.path.startsWith(WORKFLOWS)
    const inFolder = (fileName) => (file.path ? `${file.path}/${fileName}` : fileName)
    const paths = isWorkflow ? [file.path] : ['action.yml', 'action.yaml', 'Dockerfile', 'dockerfile'].map(inFolder)
    const { text, missing, path, commit } = await find(file, paths)
    if (missing) return { missing, uses: [], problems: [{ action: name, what: `this was not opened: ${missing}` }] }
    const found = isWorkflow ? findUses(name, text) : /dockerfile$/i.test(path) ? { using: 'docker', uses: [], problems: [] } : findUsesInAction(name, text)
    return { ...found, ...(commit && { commit }) }
  }

  const open = (file) => {
    const key = keyOf(file)
    if (!files.has(key)) {
      if (files.size >= MOST_OPENED) return { missing: `only the first ${MOST_OPENED} actions were opened`, uses: [] }
      files.set(key, read(file))
    }
    return files.get(key)
  }

  const readLockAt = async (repo, ref) => {
    const own = repo === visited && ref === 'HEAD'
    if (own && !hasLock) return { workflows: new Map(), problems: [] }
    const { text, missing, notFound } = await inTurn(() => get(repo, ref, LOCK_FILE))
    if (notFound && !own) return { workflows: new Map(), problems: [] }
    const { workflows, problem } = missing ? { workflows: new Map(), problem: missing } : readLock(text)
    const where = own ? { workflow: 'actions.lock' } : { action: nameOf({ repo, ref, path: LOCK_FILE }) }
    return { workflows, problems: problem ? [{ ...where, what: `we could not use this lock file, so we looked at tags instead: ${problem}` }] : [] }
  }

  const pinsFor = async (file) => {
    const key = `${file.repo.toLowerCase()}@${file.ref}`
    if (!locks.has(key)) locks.set(key, readLockAt(file.repo, file.ref))
    const commits = (await locks.get(key)).workflows.get(file.path)
    return commits && { id: keyOf(file), commits }
  }
  return { open, files, pinsFor, locks }
}

async function lookInside(start, visited, { open, pinsFor }) {
  const inside = []
  const seen = new Set()
  let level = [{ ...start, path: [start.use.written], above: [] }]
  const top = await open(start.target)
  for (let depth = 1; level.length; depth++) {
    const next = []
    const opened = await Promise.all(level.map(async (item) => {
      const { uses, commit } = await open(item.target)
      const file = { ...item.target, ref: commit ?? item.target.ref }
      const pins = uses.length && item.use.kind.endsWith('workflow') ? await pinsFor(file) : item.pins
      const foundInGuess = Boolean(item.unsure || item.foundInGuess)
      return { uses, foundInGuess, context: { file, folders: item.folders, pins, foundInGuess } }
    }))
    for (const [index, item] of level.entries()) {
      const above = [...item.above, keyOf(item.target)]
      const { uses, foundInGuess, context } = opened[index]
      for (const found of resolveAll(uses, context, visited)) {
        const { use, target, folders, unsure, lock, pins } = found
        const entry = { ...use, path: item.path, ...(target && { target }), ...(unsure && { unsure }), ...(lock && { lock }) }
        inside.push(entry)
        if (!target) continue
        const key = keyOf(target)
        const place = `${key} ${JSON.stringify(folders)} ${pins?.id} ${foundInGuess}`
        if (above.includes(key)) entry.stopped = 'it uses itself, so this never ends'
        else if (depth >= MOST_LEVELS) entry.stopped = `it is more than ${MOST_LEVELS} levels deep`
        else if (!seen.has(place)) next.push({ ...found, foundInGuess, path: [...item.path, use.written], above })
        seen.add(place)
      }
    }
    level = next
  }
  for (const entry of inside.filter((e) => e.target && !e.stopped)) {
    const { missing, commit, using, readyMadeImage } = await open(entry.target)
    if (missing) entry.stopped = missing
    Object.assign(entry, commit && { commit }, using && { using }, readyMadeImage && { readyMadeImage })
  }
  const { using, commit, readyMadeImage, missing } = top
  return { inside, ...(using && { using }), ...(commit && { commit }), ...(readyMadeImage && { readyMadeImage }), ...(missing && { stopped: missing }) }
}

function missingFromLock(uses) {
  const found = new Map()
  for (const use of uses) {
    for (const part of [use, ...use.inside]) {
      if (part.lock !== 'missing') continue
      const trail = part.path ? `, used inside ${part.path.at(-1)}` : ''
      const what = `the lock file does not list ${part.written}${trail}, so GitHub refuses to run it`
      const key = `${use.workflow} ${what}`
      if (!found.has(key)) found.set(key, { workflow: use.workflow, line: use.line, what })
    }
  }
  return [...found.values()]
}

export async function followUses({ repo, workflows, uses, problems, hasLock }) {
  const { open, files, pinsFor, locks } = opener(repo, hasLock)
  const jobs = Map.groupBy(uses, (use) => use.workflow)
  const starts = (await Promise.all([...jobs].map(async ([workflow, own]) => {
    const file = { repo, ref: 'HEAD', path: `${WORKFLOWS}${workflow}` }
    return resolveAll(own, { file, folders: [], pins: await pinsFor(file) }, repo)
  }))).flat()
  const answers = new Map()
  const more = []

  const followed = await Promise.all(starts.map(async (start) => {
    const { use, target, unsure, folders, lock, pins } = start
    const result = { ...use, ...(target && { target }), ...(unsure && { unsure }), ...(lock && { lock }), inside: [] }
    if (use.kind === 'local workflow') {
      const name = use.path.slice(WORKFLOWS.length)
      if (workflows.includes(name)) return result
      more.push({ workflow: use.workflow, line: use.line, what: `it calls ${name}, which does not exist` })
      return { ...result, stopped: 'this workflow does not exist' }
    }
    if (!target) return result
    const key = `${keyOf(target)} ${JSON.stringify(folders)} ${pins?.id}`
    if (!answers.has(key)) answers.set(key, lookInside(start, repo, { open, pinsFor }))
    return { ...result, ...(await answers.get(key)) }
  }))

  const read = await Promise.all([...files.values(), ...locks.values()])
  more.push(...missingFromLock(followed))
  if (files.size >= MOST_OPENED) more.push({ what: `only the first ${MOST_OPENED} actions were opened` })
  return { uses: followed, opened: files.size, problems: [...problems, ...more, ...read.flatMap((file) => file.problems)] }
}
