// Counts the action versions used by the measured repositories: node usage/measure.ts, with GH_TOKEN set.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { distinct, everyPart } from '../check/answer.js'
import { followUses } from '../check/follow.js'
import { eachOf, loadWorkflows } from '../check/load.js'
import { judgeAll } from '../check/verdict.js'
import { signIn } from './sign-in.ts'

const RECORDS = process.env.RECORDS ?? 'https://eduardafa.github.io/action-watchdog/known/'
const here = import.meta.dirname
const repos: string[] = JSON.parse(readFileSync(join(here, 'repos.json'), 'utf8')).languages.flatMap((l: any) => l.measured)
signIn()

const read = await eachOf(repos, async (repo: string) => {
  const followed = await followUses(await loadWorkflows(repo))
  const { uses, checked } = await judgeAll(repo, followed.uses, RECORDS)
  if (!checked) throw new Error('our records did not load')
  return { repo, checked, actions: distinct(everyPart(uses)), problems: followed.problems }
})

type Version = { name: string; commit: string; version?: string; status: string; usedBy: string[] }
const versions = new Map<string, Version>()
const kinds: Record<string, number> = {}
for (const { repo, actions } of read) {
  for (const { target, using, kind, verdict, commit } of actions as any[]) {
    const isJavaScript = /^node\d+$/.test(using ?? '')
    kinds[isJavaScript ? 'JavaScript' : using ?? kind] = (kinds[isJavaScript ? 'JavaScript' : using ?? kind] ?? 0) + 1
    if (!isJavaScript) continue
    const name = `${target.repo}${target.path && `/${target.path}`}`
    const exact = verdict.sha ?? commit ?? target.ref
    const key = `${name.toLowerCase()}@${exact}`
    const found = versions.get(key) ?? { name, commit: exact, version: verdict.version, status: verdict.status, usedBy: [] }
    if (!found.usedBy.includes(repo)) found.usedBy.push(repo)
    versions.set(key, found)
  }
}
const list = [...versions.values()].sort((a, b) => b.usedBy.length - a.usedBy.length || a.name.localeCompare(b.name) || a.commit.localeCompare(b.commit))
const problems = read.flatMap(({ repo, problems }) => problems.map((p: any) => ({ repo, ...p })))
writeFileSync(join(here, 'versions.json'), JSON.stringify({ measured: new Date().toISOString(), records: read[0].checked, repositories: repos.length, kinds, problems: problems.length, versions: list }, null, 1) + '\n')
if (process.env.PROBLEMS) writeFileSync(process.env.PROBLEMS, JSON.stringify(problems, null, 1))

const answered = (v: Version) => v.status === 'matches' || v.status === 'differs'
const uses = (some: Version[]) => some.reduce((sum, v) => sum + v.usedBy.length, 0)
const share = (part: number, all: number) => `${part} of ${all} (${Math.round((part / all) * 100)}%)`
const done = list.filter(answered)
console.log(`JavaScript versions answered: ${share(done.length, list.length)}`)
console.log(`Uses answered: ${share(uses(done), uses(list))}`)
