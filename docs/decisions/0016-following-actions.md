# 0016: Following actions inside other actions

- Status: Accepted
- Date: 2026-12-30
- Issue: EDU-173 in Linear

| Decision | Options considered | Why |
|---|---|---|
| Follow GitHub's own runner: `action.yml`, then `action.yaml`, then a `Dockerfile`, 10 levels at most | our own rules | the answer should be what GitHub would run. The rules come from the runner's source code |
| "Can change" means anything except a full commit or an image digest | trust exact versions such as `v1.2.3` | a version tag can be moved, which is what this project watches |
| Count an image a Docker action runs by tag as something hidden | only follow other actions | the image can change just like a tag |
| Work out `./` from the job's `checkout` steps | always look in the visited repository | in some projects it is another repository, or an older version |
| Say "unsure" when a `./` depends on the running job | guess, or leave it out | a wrong guess would look like a fact |
| When a pinned commit isn't found, ask GitHub if it is a tag record, at most 10 times per check | report it as gone | GitHub runs these, but the download site can't find them. Next.js and Kibana have such pins. Each question uses one of the visitor's 60 requests an hour |
| Open each action once, at most 1,000 per check, 6 downloads at a time | no limits | the biggest repository in the test needed 144 |
| After GitHub refuses, stop asking and keep what we have | try again; throw everything away | polite, and half an answer that says so is still useful |
| Don't follow the repository's own workflows from each other | follow them | they are already in the list |

**Tested** on 124 repositories: 9,981 uses, about 2,000 files opened. A separate follower written in Python agreed on 1,517
of 1,527. The other 10 are `./` paths into a checked out folder, which the Python one doesn't handle. 51 were left out
because they depend on the running job.

**Found:** 16 of 504 pinned actions (3%) use something inside that can change. They are used by 14 of the 124 repositories.

**Not covered:** what a `Dockerfile` or a script downloads, code cloned without `actions/checkout`, and paths that
start with `./../`, which are reported as unreadable.
