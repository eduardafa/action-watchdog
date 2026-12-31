// Lists the releases to rebuild, as JSON. Usage: node rebuild/plan.ts new|baseline|ACTION,ACTION
//   new:      versions without a result: each action's newest, any that appeared or moved in the last 7 days,
//             and a few of the versions other people use, most used first
//   baseline: the 50 releases from the first experiment
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Event } from '../watch/rules.ts'
import { type Release, type Result, idOf, newest } from './release.ts'
import { usedReleases } from './used.ts'

const MOST = 20
const USED_PER_RUN = 4
const root = join(import.meta.dirname, '..')
const actions: (Release & { repo: string })[] = JSON.parse(readFileSync(join(root, 'data/actions.json'), 'utf8'))
const what = process.argv[2] ?? 'new'
const pick = ({ name, tag, sha }: Release) => ({ name, tag, sha })

/** A result counts only for the same commit, so a moved version is checked again. Errors are retried. */
function done(r: Release): boolean {
  const file = join(root, 'rebuild/data', `${idOf(r)}.json`)
  if (!existsSync(file)) return false
  const old: Result = JSON.parse(readFileSync(file, 'utf8'))
  return old.sha === r.sha && old.verdict !== 'error'
}
function fresh(): Release[] {
  const latest = new Map<string, Release>()
  const { repos } = JSON.parse(readFileSync(join(root, 'watch/data/state.json'), 'utf8'))
  for (const a of actions) {
    const tags = repos[a.repo]?.tags ?? {}
    const tag = newest(tags)
    if (tag) latest.set(`${a.name}@${tag}`, { name: a.name, tag, sha: tags[tag] })
  }
  const file = join(root, 'watch/data/events.jsonl')
  const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString()
  for (const line of existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []) {
    const e: Event = JSON.parse(line)
    if (e.kind !== 'version' || !e.to || e.time < since) continue
    for (const a of actions.filter((x) => x.repo === e.repo)) latest.set(`${a.name}@${e.tag}`, { name: a.name, tag: e.tag, sha: e.to })
  }
  return [...latest.values()].filter((r) => { try { return !done(r) } catch { return false } })
}
const once = (list: Release[]) => [...new Map(list.map((r) => [idOf(r), r])).values()]
const list = what === 'new' ? once([...fresh().slice(0, MOST), ...usedReleases(root).slice(0, USED_PER_RUN)]) : actions.filter((a) => what === 'baseline' || what.split(',').includes(a.name)).map(pick)
console.log(JSON.stringify(list.map((r) => ({ ...r, id: idOf(r) }))))
