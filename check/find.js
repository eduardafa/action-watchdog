import { loadWorkflows, parseRepo } from './load.js'

const repo = parseRepo(process.argv[2] ?? '')
if (!repo) throw new Error('Usage: node check/find.js owner/name')
const { files, uses, problems } = await loadWorkflows(repo)
if (process.argv.includes('--json')) console.log(JSON.stringify({ repo, files, uses, problems }))
else {
  for (const u of uses) console.log(`${u.workflow}:${u.line}  ${u.job}  ${u.written}  (${[u.kind, u.pin].filter(Boolean).join(', ')})`)
  for (const p of problems) console.log(`! ${p.workflow ?? repo}${p.line ? `:${p.line}` : ''}  ${p.what}`)
  console.log(`${repo}: ${uses.length} uses in ${files} files, ${problems.length} problems`)
}
