import { findJobs } from './jobs.js'
import { LOCK_FILE } from './lock.js'
import { findUses } from './uses.js'

export const MOST_FILES = 300
export const MOST_BYTES = 1_000_000
const AT_ONCE = 6
const TIMEOUT = 20_000
const FOLDER = '.github/workflows'
const NAME = /^[\w-]+\/[\w.-]+$/

export class CheckError extends Error {
  constructor(reason, message, more = {}) {
    super(message)
    Object.assign(this, { reason, ...more })
  }
}

export function parseRepo(typed) {
  const path = typed.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '')
  const repo = path.split(/[?#]/)[0].split('/').slice(0, 2).join('/').replace(/\.git$/i, '')
  return NAME.test(repo) && !/\/\.{1,2}$/.test(repo) ? repo : undefined
}

async function request(url) {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })
  } catch {
    throw new CheckError('unreachable', 'GitHub did not answer. Try again in a moment.')
  }
}

function stopIfLimited(response) {
  const outOfRequests = response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0'
  if (response.status !== 429 && !outOfRequests) return
  const reset = Number(response.headers.get('x-ratelimit-reset'))
  throw new CheckError('limit', 'GitHub is limiting requests from your network.', reset ? { until: new Date(reset * 1000) } : {})
}

async function api(path) {
  const response = await request(`https://api.github.com/repos/${path}`)
  stopIfLimited(response)
  if (response.status === 404) return undefined
  if (!response.ok) throw new CheckError('unreachable', `GitHub answered ${response.status}.`)
  return response.json()
}

export async function commitOfTagRecord(repo, sha) {
  const record = await api(`${repo}/git/tags/${sha}`)
  return record?.object?.type === 'commit' ? record.object.sha : undefined
}

async function limitedText(response) {
  const reader = response.body.getReader()
  const parts = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return new Blob(parts).text()
    size += value.length
    if (size > MOST_BYTES) {
      await reader.cancel()
      return undefined
    }
    parts.push(value)
  }
}

export async function download(repo, ref, path) {
  const address = [...repo.split('/'), ...ref.split('/'), ...path.split('/')].map(encodeURIComponent).join('/')
  const response = await request(`https://raw.githubusercontent.com/${address}`)
  stopIfLimited(response)
  if (!response.ok) return { missing: `GitHub answered ${response.status}`, notFound: response.status === 404 }
  try {
    const text = await limitedText(response)
    return text === undefined ? { missing: 'it is larger than 1 MB' } : { text }
  } catch {
    return { missing: 'the download stopped halfway' }
  }
}

export async function eachOf(items, work) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker))
  return results
}

export async function loadWorkflows(repo) {
  const listing = await api(`${repo}/contents/${FOLDER}`)
  if (!Array.isArray(listing)) {
    if (listing || (await api(repo))) throw new CheckError('no workflows', 'This repository has no workflows.')
    throw new CheckError('not found', 'There is no public repository with this name. It may be private.')
  }
  const found = listing.filter((entry) => /\.ya?ml$/i.test(entry.name))
  if (!found.length) throw new CheckError('no workflows', 'This repository has no workflows.')

  const problems = []
  if (found.length > MOST_FILES) problems.push({ what: `only the first ${MOST_FILES} of ${found.length} workflow files were read` })
  if (listing.length >= 1000) problems.push({ what: 'GitHub lists only the first 1,000 files in the workflows folder' })

  const read = await eachOf(found.slice(0, MOST_FILES), async (entry) => {
    const skipped = (why) => ({ uses: [], jobs: [], problems: [{ workflow: entry.name, what: `this file was not read: ${why}` }] })
    if (entry.type !== 'file') return skipped('it is a link or a folder')
    if (entry.size > MOST_BYTES) return skipped('it is larger than 1 MB')
    const { text, missing } = await download(repo, 'HEAD', `${FOLDER}/${entry.name}`)
    if (missing) return skipped(missing)
    const { uses, problems } = findUses(entry.name, text)
    const found = findJobs(entry.name, text)
    return { uses, jobs: found.jobs, problems: [...problems, ...found.problems] }
  })
  const hasLock = listing.some((entry) => `${FOLDER}/${entry.name}` === LOCK_FILE)
  return { repo, hasLock, files: read.length, workflows: found.map((entry) => entry.name), uses: read.flatMap((r) => r.uses), jobs: read.flatMap((r) => r.jobs), problems: [...problems, ...read.flatMap((r) => r.problems)] }
}
