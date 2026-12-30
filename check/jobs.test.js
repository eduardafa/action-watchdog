import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describe, findJobs, jobsWithActions, reachOf, secretsIn } from './jobs.js'

const step = '    steps:\n      - run: x\n'
const read = (files) => reachOf(Object.entries(files).flatMap(([name, text]) => findJobs(name, text).jobs))
const one = (text) => read({ 'ci.yml': text })[0]

test('OIDC for the whole workflow, for one job, and switched off for one job', () => {
  const jobs = read({ 'ci.yml': `on: push\npermissions:\n  id-token: write\njobs:\n  a:\n${step}  b:\n    permissions:\n      contents: read\n${step}  c:\n    permissions: {}\n${step}` })
  assert.deepEqual(jobs.map((j) => j.oidc), [true, false, false])
  const [plain, publish] = read({ 'ci.yml': `on: push\npermissions: read-all\njobs:\n  a:\n${step}  publish:\n    permissions: {id-token: write, contents: write}\n${step}` })
  assert.deepEqual([plain.oidc, publish.oidc, publish.writes], [false, true, ['contents']])
})
test('limited and full permissions', () => {
  const limited = one(`on: push\npermissions:\n  contents: read\n  packages: none\njobs:\n  a:\n${step}`)
  assert.deepEqual([limited.oidc, limited.writes, limited.notStated, describe(limited)], [false, [], false, []])
  const full = one(`on: push\npermissions: write-all\njobs:\n  a:\n${step}`)
  assert.deepEqual([full.oidc, full.writesEverything], [true, true])
  assert.deepEqual(one(`on: push\npermissions: {copilot-requests: write}\njobs:\n  a:\n${step}`).writes, [])
})
test('permissions that are not stated are said to be unknown, never OIDC', () => {
  const job = one(`on: push\njobs:\n  a:\n${step}`)
  assert.deepEqual([job.notStated, job.oidc, job.writes], [true, false, []])
  assert.match(describe(job).join(), /a setting we can’t see/)
  const strange = findJobs('ci.yml', `on: push\npermissions: everything\njobs:\n  a:\n${step}`)
  assert.match(strange.problems[0].what, /don't know/)
  assert.equal(reachOf(strange.jobs)[0].notStated, true)
})
test('a called workflow gets the permissions of the job that calls it', () => {
  const caller = 'on: push\njobs:\n  release:\n    permissions: {id-token: write}\n    uses: ./.github/workflows/build.yml\n    secrets: inherit\n'
  const called = `on: workflow_call\njobs:\n  build:\n${step}`
  const [release, build] = read({ 'release.yml': caller, 'build.yml': called })
  assert.equal(release.passesAllSecrets, true)
  assert.deepEqual([build.oidc, build.notStated, build.permissionsFrom], [true, false, [{ workflow: 'release.yml', job: 'release' }]])
  assert.match(describe(build).join(), /gets permissions from release\.yml, job "release"/)
  assert.equal(read({ 'release.yml': caller, 'build.yml': called.replace('workflow_call', '[push, workflow_call]') })[1].notStated, true)
  assert.match(describe(read({ 'build.yml': called })[0]).join(), /whoever calls/)
  assert.equal(read({ 'release.yml': caller, 'build.yml': called.replace('  build:\n', '  build:\n    permissions: {}\n') })[1].oidc, false)
})
test('workflows calling each other end, however many there are', () => {
  const calls = (...names) => `on: workflow_call\njobs:\n${names.map((n, i) => `  j${i}:\n    uses: ./.github/workflows/${n}.yml\n`).join('')}`
  assert.equal(read({ 'a.yml': calls('b'), 'b.yml': calls('a') })[0].notStated, true)
  const start = performance.now()
  read(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`w${i}.yml`, calls(...Array(20).fill(`w${i + 1}`))])))
  assert.ok(performance.now() - start < 3000)
})
test('secrets by name', () => {
  const found = secretsIn(['${{ secrets.NPM_TOKEN }}', "a ${{ secrets['npm_token'] || secrets.GITHUB_TOKEN }} b ${{ SECRETS.Other }}"])
  assert.deepEqual(found, { names: ['NPM_TOKEN', 'OTHER'], all: false, someUnknown: false })
  assert.equal(secretsIn(['${{ toJSON(secrets) }}']).all, true)
  assert.equal(secretsIn(['${{ secrets.* }}']).all, true)
  assert.equal(secretsIn(['${{ secrets[matrix.name] }}']).someUnknown, true)
  assert.equal(secretsIn(["${{ secrets[format('A_{0}', matrix.x)] }}"]).someUnknown, true)
})
test('text that only looks like a secret', () => {
  for (const text of ['secrets.A', '${{ steps.secrets.outputs.a }}', '${{ steps.get-secrets.outputs.a }}', "${{ 'secrets.A' }}", '${{ env.secrets }}', '${{ my_secrets.A }}', '${{ secrets.A']) assert.deepEqual(secretsIn([text]), { names: [], all: false, someUnknown: false }, text)
  assert.deepEqual(secretsIn(["${{ format('}} {0}', secrets.A) }}"]).names, ['A'])
})
test('secrets are found anywhere in the job, and in the workflow env', () => {
  const job = one('on: push\nenv:\n  T: ${{ secrets.SHARED }}\njobs:\n  a:\n    env: &e\n      X: ${{ secrets.JOB }}\n    container:\n      credentials:\n        password: ${{ secrets.REGISTRY }}\n    steps:\n      # ${{ secrets.COMMENT }}\n      - run: echo ${{ secrets.SCRIPT }}\n      - uses: o/r@v1\n        env: *e\n        with:\n          token: ${{ secrets.INPUT }}\n')
  assert.deepEqual(job.secrets.names, ['INPUT', 'JOB', 'REGISTRY', 'SCRIPT', 'SHARED'])
})
test('a file made to be slow is stopped', () => {
  const start = performance.now()
  secretsIn(['${{ '.repeat(200_000), "${{ ' ".repeat(100_000)])
  const layers = Array.from({ length: 40 }, (_, i) => `  l${i + 1}: &l${i + 1} [*l${i}, *l${i}]\n`).join('')
  findJobs('ci.yml', `on: push\nx:\n  l0: &l0 [a]\n${layers}jobs:\n  a:\n    env: *l40\n${step}`)
  assert.ok(performance.now() - start < 3000)
})
test('jobs with something to lose and outside code come first', () => {
  const { jobs } = findJobs('ci.yml', `on: push\npermissions: {}\njobs:\n  plain:\n${step}  alone:\n    permissions: {id-token: write}\n${step}  writes:\n    permissions: {contents: write}\n${step}  oidc:\n    permissions: {id-token: write}\n${step}`)
  const use = (job, status = 'release') => ({ workflow: 'ci.yml', job, written: 'o/r@v1', verdict: { status }, inside: [{ written: 'o/i@v1', verdict: { status: 'moved' } }] })
  const sorted = jobsWithActions(jobs, [use('plain'), use('writes'), use('oidc', 'own')])
  assert.deepEqual(sorted.map((j) => j.job), ['oidc', 'writes', 'alone', 'plain'])
  assert.deepEqual(sorted[0].actions.map((a) => a.written), ['o/i@v1'], 'your own action is left out, what it uses is not')
})
