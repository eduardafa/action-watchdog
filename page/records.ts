import type { Case } from '../replay/replay.ts'
import type { Result } from '../rebuild/release.ts'
import { type Event, type Repo, type Tags, kindOf } from '../watch/rules.ts'
import { codeStatus } from './status.ts'

type Notes = Record<string, { text: string; link?: string }>
type Known = { results: Result[]; past: Result[]; corrections: Record<string, string>; notes: Notes }

export const recordFile = (repo: string) => `${repo.toLowerCase()}.json`

export function rebuildsOf(repo: string, { results, past, corrections, notes }: Known) {
  const mine = (r: Result) => r.name === repo || r.name.startsWith(`${repo}/`)
  const newer = results.filter((r) => mine(r) && r.verdict !== 'error')
  const older = past.filter((r) => mine(r) && r.verdict !== 'not scored' && !newer.some((n) => n.name === r.name && n.sha === r.sha))
  return [...newer, ...older].map((r) => {
    const { label, detail, link } = codeStatus({ ...r, verdict: corrections[`${r.name}@${r.sha}`] ?? r.verdict }, notes)
    return { path: r.name.slice(repo.length + 1), sha: r.sha, tag: r.tag, label, detail, link }
  })
}

export function movesOf(events: Event[]) {
  const moves = new Map<string, { first: string; to: string[] }>()
  for (const { tag, what, level, from, to } of events) {
    if (what !== 'moved' || level !== 'alert' || !from || !to) continue
    moves.set(tag, { first: moves.get(tag)?.first ?? from, to: [...(moves.get(tag)?.to ?? []), to] })
  }
  return Object.fromEntries(moves)
}

export function attacksOn(repo: string, cases: Case[]) {
  return cases.filter((c) => c.repo.toLowerCase() === repo.toLowerCase()).map((c) => ({ day: c.start.slice(0, 10), commits: [...new Set(Object.values(c.moved))], source: c.sources[0] }))
}

export function recordOf(repo: string, seen: Repo, events: Event[], known: Known, cases: Case[], unreachableSince?: string) {
  const split = (version: boolean): Tags => Object.fromEntries(Object.entries(seen.tags).filter(([tag]) => (kindOf(tag, seen.tags) === 'version') === version))
  return { repo, watched: true, versions: split(true), otherTags: split(false), deleted: seen.deleted ?? {}, moves: movesOf(events), rebuilds: rebuildsOf(repo, known), attacks: attacksOn(repo, cases), unreachableSince }
}
