export const STATUS = {
  bad: 'Known bad',
  moved: 'Tag moved',
  differs: 'Differs from its source',
  matches: 'Matches its source',
  release: 'Known release',
  nothing: 'Nothing to rebuild',
  unrecognised: 'Commit not recognised',
  unwatched: 'Not watched',
  own: 'Part of this repository',
  image: 'Container image',
  depends: 'Depends on the running job',
  failed: 'Could not check',
}
const FULL_LENGTH = /^[0-9a-f]{40}$/i
const FROM_REBUILD = { Matches: 'matches', 'Matches except formatting': 'matches', Explained: 'differs', 'Under review': 'differs' }

const own = (map, name) => (map && Object.hasOwn(map, name) ? map[name] : undefined)
const namesOf = (map, sha) => Object.keys(map ?? {}).filter((name) => map[name] === sha)
const answer = (status, detail, more) => ({ status, label: STATUS[status], detail, ...more })

function commitOf({ target, commit }, record) {
  if (FULL_LENGTH.test(target.ref)) return { sha: (commit ?? target.ref).toLowerCase() }
  const tag = target.ref.replace(/^refs\/tags\//, '')
  return { tag, sha: own(record.versions, tag) ?? own(record.otherTags, tag) }
}

function unknownRef(ref, record) {
  if (ref === 'HEAD') return 'It uses whatever the project’s main branch holds at that moment.'
  if (own(record.deleted, ref)) return `The project deleted ${ref} after we first saw it.`
  return `${ref} isn’t a tag we know. It may be a branch, which can change at any time, or newer than our last check.`
}

function moveBehind({ tag, sha }, moves = {}) {
  if (own(moves, tag)) return { tag, ...moves[tag] }
  const found = Object.entries(moves).find(([, move]) => sha !== move.first && move.to.includes(sha))
  return found && { tag: found[0], ...found[1] }
}

export function judge(use, record, visited) {
  const { target, kind } = use
  if (kind === 'image') return answer('image', 'We don’t check container images.')
  if (use.unsure) return answer('depends', `We can’t tell which code this is: ${use.unsure}.`)
  if (target.repo.toLowerCase() === visited.toLowerCase() && target.ref === 'HEAD') return answer('own', 'This code is in the repository you are checking.')
  if (!record) return answer('unwatched', 'We don’t watch this project, so we can’t say anything about it.')
  if (record.failed) return answer('failed', 'Our record of this project didn’t load. Try again in a moment.')

  const which = commitOf(use, record)
  const { tag, sha } = which
  const attack = sha && record.attacks.find(({ commits }) => commits.includes(sha))
  if (attack) return answer('bad', `This exact commit was part of an attack on ${attack.day}.`, { sha, link: attack.source })
  if (!record.watched) return answer('unwatched', 'We don’t watch this project. We only know the commits of a past attack on it, and this isn’t one of them.')
  if (!sha) return answer('unrecognised', unknownRef(target.ref, record))

  const move = moveBehind(which, record.moves)
  if (move) return answer('moved', `${move.tag} ${sha === move.first ? 'moved to different code after we first saw it, and has moved back' : 'points at different code than when we first saw it'}. That can be an innocent correction.`, { sha, version: move.tag })

  const rebuilt = record.rebuilds.find((r) => r.sha === sha && r.path === target.path)
  const releases = namesOf(record.versions, sha)
  const past = [...namesOf(record.deleted, sha), ...Object.keys(record.moves).filter((name) => record.moves[name].first === sha)]
  const version = rebuilt?.tag ?? (releases.includes(tag) ? tag : releases[0]) ?? past[0]
  const found = { sha, ...(version && { version }) }
  const status = own(FROM_REBUILD, rebuilt?.label)
  if (status) return answer(status, status === 'differs' && rebuilt.label === 'Explained' ? `We know why: ${rebuilt.detail}` : rebuilt.detail, { ...found, ...(rebuilt.label === 'Explained' && { explained: true }), ...(rebuilt.link && { link: rebuilt.link }) })
  const pointer = tag ?? namesOf(record.otherTags, sha)[0]
  if (!version) return answer('unrecognised', pointer ? `${pointer} points here, but no exact version like v1.2.3 does, so we can’t tell if it’s a release.` : 'This commit isn’t one of the project’s versions. It may be newer than our last check, or a commit between two versions.', found)
  if (kind.endsWith('workflow') || use.using === 'composite' || (use.using === 'docker' && !use.readyMadeImage)) return answer('nothing', 'It has no compiled file of its own. The code you can read is the code that runs.', found)
  if (use.readyMadeImage) return answer('release', 'It runs a ready-made container image, and we don’t check what is inside.', found)
  return answer('release', rebuilt ? `We couldn’t rebuild it. ${rebuilt.detail}` : 'The commit is a release we know, but we haven’t rebuilt it.', found)
}

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`${response.status}`)
  return response.json()
}

export async function judgeAll(repo, uses, address) {
  const index = await json(new URL('index.json', address)).catch(() => undefined)
  const files = new Map()
  const recordOf = (project) => {
    if (!index) return { failed: true }
    const file = own(index.projects, project.toLowerCase())
    if (!file) return undefined
    if (!files.has(file)) files.set(file, json(new URL(file, address)).catch(() => ({ failed: true })))
    return files.get(file)
  }
  const withVerdict = async (use) => ({ ...use, verdict: judge(use, use.target && (await recordOf(use.target.repo)), repo) })
  const judged = await Promise.all(uses.map(async (use) => ({ ...(await withVerdict(use)), inside: await Promise.all(use.inside.map(withVerdict)) })))
  return { uses: judged, ...(index && { checked: index.checked }) }
}
