# What a job can reach

An action runs with everything its job has. So for each job we say what that is, and which outside actions run in it.
Everything comes from the workflow files. It shows what could be lost, not that something is wrong.

| We say | Rule | GitHub's documentation |
|---|---|---|
| can request an OIDC token | `id-token: write`, or `write-all` | [OpenID Connect](https://docs.github.com/en/actions/reference/security/oidc) |
| can change this repository | any other `write`, listed by name. `copilot-requests` is left out, because it changes nothing here | [permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) |
| uses secrets | the job, or the `env` of the whole workflow, names them | [secrets context](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#secrets-context) |
| can read all secrets at once | it uses `secrets` as a whole, such as `toJSON(secrets)` | the same |
| passes all secrets | it calls a workflow with `secrets: inherit` | [secrets.inherit](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idsecretsinherit) |
| permissions not stated | neither the job nor its workflow has `permissions` | [permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) |

**Which permissions count.** The job's own replace the workflow's completely. Anything left out of a list is off.

**When nothing is stated,** a setting outside the files decides. The job may be able to change the repository, but it can't
request an OIDC token, which always has to be stated. We confirmed this in public job logs on 2026-12-30.

**Workflows that call each other.** A called workflow that states nothing gets the permissions of the job that calls it. We
follow this inside the repository, and name the job they came from.

**`GITHUB_TOKEN` isn't listed as a secret.** Every job has it, and the permissions already say what it can do.

## What we can't see
- The repository's default permissions, and the values or number of its secrets
- Rules on an environment, such as a required review
- Which cloud accounts accept the OIDC token
- Runs from forks, which usually get fewer permissions and no secrets
- Secrets fetched while the job runs, for example from a vault

For risky triggers and cache poisoning, use [zizmor](https://github.com/zizmorcore/zizmor).
