import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { type Event, type Tags, kindOf } from '../watch/rules.ts'

const REPO = 'tj-actions/changed-files'
const MALICIOUS_COMMIT = '0e58ed8671d6b60d0890c21b07f8835ace038e67'
const here = import.meta.dirname
const run = promisify(execFile)
export type Check = { alerts: number; reviews: number; normal: number }
export type Replay = { repo: string; commit: string; tags: number; versions: number; before: Check; attack: Check; stillThere: Check; restored: Check; page: string; examples: { tag: string; from: string }[] }

export async function replay(): Promise<Replay> {
  const clean: Tags = JSON.parse(readFileSync(join(here, 'tags.json'), 'utf8'))
  const attacked: Tags = Object.fromEntries(Object.keys(clean).map((tag) => [tag, MALICIOUS_COMMIT]))
  let served = clean
  const server = createServer((request, response) => {
    if (request.url?.split('?')[0] !== `/${REPO}/info/refs`) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Type': 'text/plain' }).end(Object.entries(served).map(([tag, sha]) => `${sha}\trefs/tags/${tag}\n`).join(''))
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const root = mkdtempSync(join(tmpdir(), 'replay-'))
  try {
    const data = join(root, 'watch/data')
    mkdirSync(data, { recursive: true })
    mkdirSync(join(root, 'page'))
    copyFileSync(join(here, '../page/notes.json'), join(root, 'page/notes.json'))
    writeFileSync(join(data, 'repos.json'), JSON.stringify([REPO]))
    const eventFile = join(data, 'events.jsonl')
    const events = (): Event[] => (existsSync(eventFile) ? readFileSync(eventFile, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [])
    const check = async (tags: Tags) => {
      served = tags
      const seenBefore = events().length
      await run(process.execPath, [join(here, '../watch/watch.ts'), data, `http://127.0.0.1:${(server.address() as AddressInfo).port}`])
      const fresh = events().slice(seenBefore)
      const count = (level: string) => fresh.filter((e) => e.level === level).length
      return { fresh, totals: { alerts: count('alert'), reviews: count('review'), normal: count('info') } }
    }
    await check(clean)
    const before = await check(clean)
    const attack = await check(attacked)
    await run(process.execPath, [join(here, '../page/build.ts'), join(root, 'out'), root])
    const page = readFileSync(join(root, 'out/index.html'), 'utf8').match(/<span class="status bad">([^<]+)</)?.[1] ?? 'no warning'
    const stillThere = await check(attacked)
    const restored = await check(clean)
    const alerts = attack.fresh.filter((e) => e.level === 'alert' && e.to === MALICIOUS_COMMIT)
    const examples = ['v1.0.0', 'v35.7.7-sec', 'v44.5.1', 'v45.0.4'].map((tag) => ({ tag, from: alerts.find((e) => e.tag === tag)!.from! }))
    return {
      repo: REPO, commit: MALICIOUS_COMMIT, tags: Object.keys(clean).length, versions: Object.keys(clean).filter((tag) => kindOf(tag, clean) === 'version').length,
      before: before.totals, attack: attack.totals, stillThere: stillThere.totals, restored: restored.totals, page, examples,
    }
  } finally {
    server.close()
    rmSync(root, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const result = await replay()
  writeFileSync(join(here, 'result.json'), JSON.stringify(result, null, 1) + '\n')
  console.log(result)
}
