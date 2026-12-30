import { canChange, followUses } from './follow.js'
import { jobsWithActions } from './jobs.js'
import { CheckError, loadWorkflows, parseRepo } from './load.js'
import { STATUS, judgeAll } from './verdict.js'

const RECORDS = process.env.RECORDS ?? 'https://eduardafa.github.io/action-watchdog/known/'
const stop = (message) => {
  console.error(message)
  process.exit(1)
}
const repo = parseRepo(process.argv[2] ?? '') ?? stop('Usage: node check/find.js owner/name [--json]')
const orStop = (error) => stop(error instanceof CheckError ? error.message : error)
const loaded = await loadWorkflows(repo).catch(orStop)
const followed = await followUses(loaded).catch(orStop)
const { uses, checked } = await judgeAll(repo, followed.uses, RECORDS)
const { opened, problems } = followed
const jobs = jobsWithActions(loaded.jobs, uses)

if (process.argv.includes('--json')) console.log(JSON.stringify({ repo, jobs, uses, opened, problems, checked }))
else {
  const exposed = jobs.filter((job) => job.exposed && job.actions.length)
  if (exposed.length) console.log(`Jobs that run outside code and have something to lose (${exposed.length} of ${jobs.length}, most exposed first)`)
  for (const job of exposed) {
    const counts = Object.values(STATUS).map((label) => [label, new Set(job.actions.filter((a) => a.verdict.label === label).map((a) => a.written)).size]).filter(([, n]) => n)
    console.log(`  ${job.workflow}, job "${job.job}"\n${job.reach.map((line) => `      ${line}`).join('\n')}\n      runs outside code: ${counts.map(([label, n]) => `${n} ${label.toLowerCase()}`).join(', ')}`)
  }
  const everything = uses.flatMap((use) => [use, ...use.inside])
  for (const [status, label] of Object.entries(STATUS)) {
    const lines = new Map(everything.filter((u) => u.verdict.status === status).map((u) => [`${u.written}${u.lock === 'locked' ? ' (locked)' : ''}`, u]))
    if (lines.size) console.log(`\n${label} (${lines.size})\n${[...lines].map(([name, { written, verdict: v }]) => `  ${name}${v.version && !written.endsWith(`@${v.version}`) ? `  # ${v.version}` : ''}\n      ${v.detail}${v.link ? ` ${v.link}` : ''}`).join('\n')}`)
  }
  const hidden = new Set(uses.filter((u) => !canChange(u)).flatMap((u) => u.inside.filter(canChange).map((i) => [...i.path, i.written].join(' → '))))
  if (hidden.size) console.log(`\nCan change without notice, inside something that looks fixed:\n${[...hidden].map((h) => `  ${h}`).join('\n')}`)
  const notCovered = new Set(everything.filter((u) => u.lock === 'not covered').map((u) => u.written))
  if (notCovered.size) console.log(`\nCan change without notice, because lock files don’t cover other workflows or container images:\n${[...notCovered].map((written) => `  ${written}`).join('\n')}`)
  if (problems.length) console.log(`\nWe could not read:\n${problems.map((p) => `  ${p.workflow ?? p.action ?? repo}${p.line ? `:${p.line}` : ''}  ${p.what}`).join('\n')}`)
  console.log(`\n${repo}: ${uses.length} uses, ${opened} actions and workflows opened. Our records are from ${checked ?? 'an unknown time: they did not load'}.`)
}
