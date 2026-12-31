import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Release, type Result, idOf } from './release.ts'

export type Used = { name: string; commit: string; version?: string; status: string; usedBy: string[] }
type Known = { used: Used[]; watched: string[]; renamed: Record<string, string>; past: Result[]; hasResult: (r: Release) => boolean }

export function stillToRebuild({ used, watched, renamed, past, hasResult }: Known): Release[] {
  const ourName = new Map([...Object.entries(renamed).map(([old, now]) => [now, old]), ...watched.map((repo) => [repo, repo])].map(([name, ours]) => [name.toLowerCase(), ours]))
  const tried = new Set(past.filter((r) => r.verdict !== 'not scored').map((r) => `${r.name}@${r.sha}`))
  return used.flatMap(({ name, commit, version, status }) => {
    const [owner, project, ...folder] = name.split('/')
    const repo = ourName.get(`${owner}/${project}`.toLowerCase())
    if (status !== 'release' || !version || !repo) return []
    const release = { name: [repo, ...folder].join('/'), tag: version, sha: commit }
    return tried.has(`${release.name}@${commit}`) || hasResult(release) ? [] : [release]
  })
}

export function usedReleases(root: string): Release[] {
  const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
  const hasResult = (r: Release) => {
    const file = `rebuild/data/${idOf(r)}.json`
    return existsSync(join(root, file)) && read(file).sha === r.sha
  }
  return stillToRebuild({ used: read('usage/versions.json').versions, watched: read('watch/data/repos.json'), renamed: read('page/renamed.json'), past: read('data/past-releases.json'), hasResult })
}

export function shareAnswered(used: Used[], answered: (name: string, sha: string) => boolean) {
  const uses = (some: Used[]) => some.reduce((sum, v) => sum + v.usedBy.length, 0)
  const done = used.filter((v) => answered(v.name.toLowerCase(), v.commit))
  return { versions: done.length / used.length, uses: uses(done) / uses(used), doneVersions: done.length, doneUses: uses(done) }
}
