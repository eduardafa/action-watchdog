import { canChange, followUses } from './follow.js'
import { CheckError, loadWorkflows, parseRepo } from './load.js'
import { STATUS, judgeAll } from './verdict.js'

const RECORDS = process.env.RECORDS ?? 'https://eduardafa.github.io/action-watchdog/known/'
const stop = (message) => {
  console.error(message)
  process.exit(1)
}
const repo = parseRepo(process.argv[2] ?? '') ?? stop('Usage: node check/find.js owner/name [--json]')
const followed = await loadWorkflows(repo).then(followUses).catch((error) => stop(error instanceof CheckError ? error.message : error))
const { uses, checked } = await judgeAll(repo, followed.uses, RECORDS)
const { opened, problems } = followed

if (process.argv.includes('--json')) console.log(JSON.stringify({ repo, uses, opened, problems, checked }))
else {
  const everything = uses.flatMap((use) => [use, ...use.inside])
  for (const [status, label] of Object.entries(STATUS)) {
    const lines = new Map(everything.filter((u) => u.verdict.status === status).map((u) => [u.written, u.verdict]))
    if (lines.size) console.log(`\n${label} (${lines.size})\n${[...lines].map(([written, v]) => `  ${written}${v.version && !written.endsWith(`@${v.version}`) ? `  # ${v.version}` : ''}\n      ${v.detail}${v.link ? ` ${v.link}` : ''}`).join('\n')}`)
  }
  const hidden = new Set(uses.filter((u) => !canChange(u)).flatMap((u) => u.inside.filter(canChange).map((i) => [...i.path, i.written].join(' → '))))
  if (hidden.size) console.log(`\nCan change without notice, inside something that looks fixed:\n${[...hidden].map((h) => `  ${h}`).join('\n')}`)
  if (problems.length) console.log(`\nWe could not read:\n${problems.map((p) => `  ${p.workflow ?? p.action ?? repo}${p.line ? `:${p.line}` : ''}  ${p.what}`).join('\n')}`)
  console.log(`\n${repo}: ${uses.length} uses, ${opened} actions and workflows opened. Our records are from ${checked ?? 'an unknown time: they did not load'}.`)
}
