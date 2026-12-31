// Chooses the repositories: node usage/select.ts, with GH_TOKEN set. The rule is in docs/usage-plan.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadWorkflows } from '../check/load.js'
import { signIn } from './sign-in.ts'

const LANGUAGES = ['JavaScript', 'TypeScript', 'Python', 'Go', 'Rust', 'Java', 'C++', 'C#', 'PHP', 'Ruby']
const MEASURED = 10
const RESERVED = 3
const EVERY = 4
const ACTIVE_SINCE = '2026-10-01'
const here = import.meta.dirname
const seen = new Set(JSON.parse(readFileSync(join(here, 'seen.json'), 'utf8')).map((r: string) => r.toLowerCase()))
signIn()

async function usesOutsideActions(repo: string): Promise<boolean> {
  try {
    return (await loadWorkflows(repo)).uses.some((use: any) => use.kind === 'action')
  } catch (error: any) {
    if (error.reason === 'no workflows') return false
    throw error
  }
}

const chosen = await Promise.all(LANGUAGES.map(async (language) => {
  const query = new URLSearchParams({ q: `language:"${language}" archived:false pushed:>=${ACTIVE_SINCE}`, sort: 'stars', per_page: '100' })
  const answer = await fetch(`https://api.github.com/search/repositories?${query}`)
  if (!answer.ok) throw new Error(`search for ${language}: ${answer.status}`)
  const measured: string[] = []
  const reserved: string[] = []
  const owners = new Set<string>()
  for (const { full_name: repo, owner } of (await answer.json()).items) {
    if (measured.length >= MEASURED && reserved.length >= RESERVED) break
    if (owners.has(owner.login) || !(await usesOutsideActions(repo))) continue
    const turn = reserved.length < RESERVED && measured.length >= (EVERY - 1) * (reserved.length + 1)
    if (turn && !seen.has(repo.toLowerCase())) reserved.push(repo)
    else if (measured.length < MEASURED) measured.push(repo)
    else continue
    owners.add(owner.login)
  }
  return { language, measured, reserved }
}))
writeFileSync(join(here, 'repos.json'), JSON.stringify({ chosen: new Date().toISOString(), languages: chosen }, null, 1) + '\n')
for (const { language, measured, reserved } of chosen) console.log(`${language}: ${measured.length} measured, ${reserved.length} reserved`)
