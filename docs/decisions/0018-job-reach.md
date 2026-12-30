# 0018: What each job can reach

- Status: Accepted
- Date: 2026-12-30
- Issue: EDU-175 in Linear. The rules are in [what a job can reach](../job-reach.md).

| Decision | Options considered | Why |
|---|---|---|
| Unstated permissions are "not stated", never OIDC | assume the worst; assume read-only | a setting we can't see decides the rest, and real job logs show it never includes OIDC |
| Follow permissions into called workflows in the same repository | say "unknown" | the calling job is in the files too, so we can know |
| List every `write`, not only `contents` | only the ones we find dangerous | choosing would be a hidden score |
| Leave out `GITHUB_TOKEN` | list it for every job | everyone has it, and it would hide the real secrets |
| Order: OIDC, then secrets, then write access, then not stated. Jobs without outside code go last | a score; the order in the files | stolen OIDC tokens and secrets work outside this repository. The order is explained, and there is no number |
| Count a secret for the whole job, even if one step uses it | per step | the tj-actions attack read secrets from the machine's memory, not only its own step's |

**Tested** on 3,611 jobs from 124 repositories against a separate version written in Python. 3,568 were the same. In the other 43 the
Python one was fooled by a step named "secrets". A test with 300 workflows calling each other 6,000 times takes under 3 seconds.

**Found:** 958 of the 3,611 jobs (27%) can request an OIDC token, and 304 (8%) don't state all their permissions.
