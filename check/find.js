import { canChange, followUses } from './follow.js'
import { CheckError, loadWorkflows, parseRepo } from './load.js'

const stop = (message) => {
  console.error(message)
  process.exit(1)
}
const repo = parseRepo(process.argv[2] ?? '') ?? stop('Usage: node check/find.js owner/name [--json]')
const found = await loadWorkflows(repo).then(followUses).catch((error) => stop(error instanceof CheckError ? error.message : error))

if (process.argv.includes('--json')) console.log(JSON.stringify({ repo, ...found }))
else {
  const { uses, opened, problems } = found
  for (const u of uses) console.log(`${u.workflow}:${u.line}  ${u.job}  ${u.written}  (${[u.kind, u.pin, u.unsure].filter(Boolean).join(', ')})`)
  const hidden = new Set(uses.filter((u) => !canChange(u)).flatMap((u) => u.inside.filter(canChange).map((i) => [...i.path, i.written].join(' → '))))
  if (hidden.size) console.log(`\nCan change without notice, inside something that looks fixed:\n${[...hidden].map((h) => `  ${h}`).join('\n')}`)
  if (problems.length) console.log(`\nWe could not read:\n${problems.map((p) => `  ${p.workflow ?? p.action ?? repo}${p.line ? `:${p.line}` : ''}  ${p.what}`).join('\n')}`)
  console.log(`\n${repo}: ${uses.length} uses, ${opened} actions and workflows opened, ${hidden.size} hidden ones can change, ${problems.length} problems`)
}
