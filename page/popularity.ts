// Updates popularity.json: node page/popularity.ts (stars only) or node page/popularity.ts all. Needs GH_TOKEN.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

type Popularity = { starsFrom: string; usedByFrom: string; repos: Record<string, { stars?: number; usedBy?: number }> }
const file = join(import.meta.dirname, 'popularity.json')
const watched: string[] = JSON.parse(readFileSync(join(import.meta.dirname, '../watch/data/repos.json'), 'utf8'))
const old: Popularity = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { starsFrom: '', usedByFrom: '', repos: {} }
const inBatches = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))
const REGISTRY = 'https://packages.ecosyste.ms/api/v1/registries/github%20actions/packages'

async function json(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000), ...options, headers: { 'User-Agent': 'action-list-builder/1.0', ...options.headers } })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.json()
}

async function starsOf(names: string[]): Promise<[string, number][]> {
  const fields = names.map((full, i) => {
    const [owner, name] = full.split('/').map((s) => JSON.stringify(s))
    return `r${i}: repository(owner: ${owner}, name: ${name}) { stargazerCount }`
  })
  const { data } = await json('https://api.github.com/graphql', { method: 'POST', headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` }, body: JSON.stringify({ query: `{ ${fields.join(' ')} }` }) })
  if (!data) throw new Error('GitHub sent no star counts')
  return names.flatMap((name, i): [string, number][] => (data[`r${i}`] ? [[name, data[`r${i}`].stargazerCount]] : []))
}

async function usedByCounts(): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const add = (p: any) => {
    const repo = p.name.split('/').slice(0, 2).join('/').toLowerCase()
    counts.set(repo, Math.max(counts.get(repo) ?? 0, p.dependent_repos_count))
  }
  for (const pages of inBatches(Array.from({ length: 16 }, (_, i) => i + 1), 4)) {
    const lists = await Promise.all(pages.map((page) => json(`${REGISTRY}?sort=dependent_repos_count&order=desc&per_page=100&page=${page}`)))
    lists.flat().forEach(add)
  }
  for (const repo of watched.filter((r) => !counts.has(r.toLowerCase()))) await json(`${REGISTRY}/${encodeURIComponent(repo)}`).then(add, () => {})
  return counts
}

const today = new Date().toISOString().slice(0, 10)
const [stars, usedBy] = await Promise.all([Promise.all(inBatches(watched, 100).map(starsOf)).then((lists) => new Map(lists.flat())), process.argv[2] === 'all' ? usedByCounts() : undefined])
const repos = Object.fromEntries(watched.map((repo) => [repo, { stars: stars.get(repo) ?? old.repos[repo]?.stars, usedBy: usedBy ? usedBy.get(repo.toLowerCase()) : old.repos[repo]?.usedBy }]))
writeFileSync(file, JSON.stringify({ starsFrom: today, usedByFrom: usedBy ? today : old.usedByFrom, repos }, null, 1) + '\n')
const having = (key: 'stars' | 'usedBy') => Object.values(repos).filter((r) => r[key] !== undefined).length
console.log(`${watched.length} projects: stars for ${having('stars')}, users for ${having('usedBy')}`)
