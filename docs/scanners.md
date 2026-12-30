# What existing workflow scanners already do

- Checked: 2026-12-30
- Question: what would version 2 show that no existing tool does?

## Short answer
**Go, but with a narrower version 2.** Listing a repository's actions, including hidden ones, is no longer new. None of
the tools we checked says whether the exact code you run matches its source and is still the code that was released.

## The tools

| Tool | Setup | Follows actions inside other actions | Compares compiled code with source | Knows if a tag moved | Shows what a hijacked action could reach | How we checked |
|---|---|---|---|---|---|---|
| [GitHub lock files](https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available/) | GitHub CLI extension and a committed file | **yes** | no | **prevents it**: runs the locked commit | no | ran it |
| [zizmor](https://github.com/zizmorcore/zizmor) 1.34.0 | one program | no | no | no | partly: risky triggers, permissions and secrets, not per action | ran it |
| [OpenSSF Scorecard](https://github.com/ossf/scorecard) 5.7.0 | one program; public scores for many projects | no | no | no | partly: permissions only | ran it |
| [poutine](https://github.com/boostsecurityio/poutine) 1.1.7 | one program | only actions stored in the scanned repository | no | no | partly: risky patterns | ran it |
| [GitHub's dependency graph](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-the-dependency-graph) | none, where it's on | not tested | no | no | no | read one project's data |
| [StepSecurity](https://app.stepsecurity.io/securerepo) | GitHub sign-in; some parts are paid | unknown | not mentioned | unknown | unknown | documentation only |
| [gh-gha-scan](https://github.com/conspirates/gh-gha-scan) | GitHub CLI extension | **yes** | no | no | no | documentation only |
| [ForesightOps](https://github.com/addharshini/foresightops) | Python and a GitHub key | not mentioned | no | no | **yes**, for one past run | documentation only |
| [reproducing-actions](https://github.com/ericcornelissen/reproducing-actions) | none, it's a list | no | **yes**, 56 actions listed | no | no | documentation only |

"No" for a tool we ran means it didn't report our trap, or doesn't list the check in its documentation.

## The traps
We made a [throwaway repository](https://github.com/eduardafa/action-watchdog-test) with three workflows that never run:

| Trap | Lock file tool | zizmor | Scorecard | poutine |
|---|---|---|---|---|
| Pinned action that uses an unpinned one inside | **found, two levels deep** | missed | missed | missed |
| Tag that moved after release | locks the new commit, without a warning | says "unpinned", not "moved" | says "unpinned", not "moved" | not reported |
| Compiled file that differs from its source | locks it, without a warning | missed | missed | missed |

The last two rows for the lock file tool matter most. GitHub says so itself: lock files "don't determine whether a
dependency is safe". Lock a bad commit, and you keep running it.

The other two repositories were `cli/cli`, where zizmor ran on a local copy and Scorecard's public data was read, and our
own, which isn't in GitHub's dependency graph. We didn't run every tool on all three.

## Would we have an answer?
We looked at the workflows of ten well-known projects: 330 actions, counted once per project and version.

| | Actions | Share |
|---|---|---|
| Commit matches a release we have on record | 230 | 70% |
| We also rebuilt that exact commit | 133 | 40% |

Of the 133, 110 match exactly, 22 differ only in formatting and 1 differs. So "we don't know" would still be a common
answer, and the page must say it plainly. One of the ten projects has a lock file, as do 28 of the 1,003 we watch.

## Stolen secrets and OIDC
OIDC lets a workflow swap a short-lived token for access to a cloud account or package registry. Recent attacks:

| Attack | How they got in | Would tag watching or rebuilding catch it? |
|---|---|---|
| tj-actions, 2025 | moved the tags of a popular action | **yes**, see the replays |
| [TanStack](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem), May 2026 | a risky pull request trigger and a poisoned cache, then took the OIDC token from memory | no: no action changed |
| [4,837 stolen accounts](https://thehackernews.com/2026/11/4837-hijacked-github-accounts-ran-ci.html), November 2026 | pushed a stealer into workflows with real accounts | no |
| [HashiCorp](https://www.infoq.com/news/2026/12/hashicorp-ci-credential-theft/), December 2026 | bot accounts pushed workflows that read secrets | no |

We only catch attacks that arrive **through an action**. Version 2 could still show the exposure in advance: which jobs may
request an OIDC token or use secrets, and which outside actions run in those same jobs. zizmor already looks for risky
triggers and cache poisoning, so we should point to it instead of copying it.

## What this changes in version 2
1. **Lead with the verdict, not the map:** "Is the code you run the code that was released?"
2. **Read lock files too**, and check what was locked. They're the natural partner, not the enemy.
3. **Put jobs with secrets or OIDC first**, since that's where a bad action does the most harm.
4. **Rebuild more than 50 actions.** At 40%, this is the weakest part.
5. **Make the "Replay the attack" button optional.** It explains the risk well, but isn't what makes this different.

## Limits
- Our traps are few and made by us. A miss shows what a tool did here, not that it's bad: most were built for other jobs.
- There may be tools we didn't find, or paid features we couldn't see.
- Only actions named directly in workflows were counted, not the ones inside them.
