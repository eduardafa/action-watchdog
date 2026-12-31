# Version 2 design

Status: approved on 2026-12-30. Finding every action, following actions inside them, the verdict for each what each job can reach, and the page are built (`check/`).

## What it does
Version 1 answers "is this action OK?" Version 2 answers it for your whole repository. Paste a public GitHub repository,
and the page answers:

> **Is the code your workflows run the code that was released?**

It checks every action the workflows use, including actions inside other actions, and puts the jobs that can reach
secrets first.

## Why this and not a map
The [scanner comparison](scanners.md) changed the plan. GitHub's lock files already list hidden actions and stop moved
tags. No tool we checked says whether the locked code matches its source.

Hidden risk is also rarer than expected. In ten well-known projects, 1 of 178 pinned actions used something unpinned inside.

## What the visitor sees

    [ cli/cli                                   ] [Check]

    19 of 20 actions run a release we know.
    11 were rebuilt and match. 9 we can't answer for yet.

    Look at these first
      release.yml, job "publish"    can request an OIDC token, uses 3 secrets
        some/action@v2              not pinned, so it can change without notice
                                    Pin it:  some/action@4f1c…  # v2.3.1

    Everything else
      ...

The numbers in this example are invented. Each result has a link to share, and there is an example to try.

### What we say about each action
| Status | Meaning |
|---|---|
| Known bad | this exact commit was part of a published attack |
| Tag moved | the version you use moved after we first saw it |
| Differs from its source | rebuilt, and not the same; under review or explained |
| Matches its source | rebuilt, and the same, or the same except formatting |
| Known release | the commit is a release we have on record, but we haven't rebuilt it |
| Nothing to rebuild | no compiled file, so the code you can read is the code that runs |
| Commit not recognised | we watch the project, but this commit isn't one of its versions |
| Not watched | we don't know this project |
| Part of this repository | your own code |
| Container image | we don't check images |
| Depends on the running job | which code runs is only decided then |
| Could not check | our record didn't load |

Rules:
- A result only speaks for the exact commit, never for a newer version.
- "Not watched" and "not recognised" never look like "safe" or "dangerous".
- "Matches its source" never becomes "safe". The source itself can be bad.
- A tag's commit comes from our last check, so the page shows when that was.

### What a job can reach
For each job, from its workflow file only:

| We say | When |
|---|---|
| can request an OIDC token | `id-token: write` applies to the job |
| can change this repository | a `write` permission applies to the job; we list which |
| uses secrets | the job names them; we list the names |
| passes all secrets | it calls a workflow with `secrets: inherit` |
| permissions not stated | they come from a setting we can't see, so we say so |

An action runs with everything its job has, so every action in the job is shown with it. The exact rules are in
[what a job can reach](job-reach.md). This shows exposure and doesn't stop an attack. For risky triggers and cache poisoning we link to [zizmor](https://github.com/zizmorcore/zizmor).

## How it works
Everything runs **in the visitor's browser**. We never learn which repository was checked.

1. List the workflow files: one GitHub API request.
2. Download them, and `actions.lock` if there is one, from `raw.githubusercontent.com`.
3. Find every `uses:`. For each action, download its `action.yml` and follow what it uses.
4. For a workflow covered by the lock file, use the locked commit instead of the tag. The rules are in
   [decision 0019](decisions/0019-lock-files.md).
5. Load our results for those projects only, from one small file per project on our page.

Tested on 2026-12-30: both GitHub addresses accept requests from a web page. The API allows 60 an hour per visitor, and
only step 1 normally uses it (a pin that names a tag record needs one more). We couldn't find a published limit for the downloads, so step 2 runs a few at a time and stops
politely if refused.

### Limits
| Limit | Value | Why |
|---|---|---|
| Workflow files | 300 | the largest of the ten projects has 165 |
| Size of one file | 1 MB | the visitor's browser has to read it |
| Depth | 10 levels | the most GitHub allows |
| Actions opened | 1,000 | the largest of 124 repositories needed 144 |
| Tag record lookups | 10 | each uses one of the visitor's API requests |

When a limit is reached, or a file can't be read, the page says what was left out.

### Reading YAML
We use the `yaml` package, copied into the repository at a fixed version. It is the project's first outside code. A
hand-written reader could miss a `uses:` line and wrongly say "all fine".

## Safety
- Everything in a repository is untrusted: names and versions are shown as text only, and nothing is ever run.
- The page's security policy only allows connections to our page and the two GitHub addresses.
- No login, no key, no private repositories, nothing stored.
- The shared link keeps the repository after a `#`, which browsers don't send to the server.

## Answering more often
This is the weakest part. The ten projects use 180 different versions of JavaScript actions, and we rebuilt 58 of them (32%).
The 122 missing ones come from 70 projects, and many are other versions of projects we already rebuild.

So the rebuilder should follow **what people use**, not only new releases:
1. Collect the versions used in 100 well-known repositories, not including the ones used for the final test.
2. Rebuild the most used first, at most a few an hour.
3. Publish the share we can answer, whatever it is.

Target: a rebuild result for **70%** of the JavaScript actions in the test repositories.

## Milestones
1. **Research and design.** *Done when* this page is approved.
2. **Check any repo.** *Done when* someone can paste a public repository and understand the result without help.
3. **Answer more often.** *Done when* the 70% target is met, or we have published why it can't be.
4. **Prove it and launch.** *Done when* 20 repositories were checked by hand and the score is public.

The final test has three targets, set now: every `uses:` line found, no wrong verdict, and no wrong statement about what
a job can reach.

**Optional, after launch:** the "Replay the attack" button.
**Not in version 2:** private repositories, accounts, a badge, a GitHub app, rebuilding Docker images, fixing workflows.

## Risks
| Risk | Plan |
|---|---|
| "We don't know" is the most common answer | measure it first (milestone 3), and say it plainly |
| GitHub limits downloads from the browser | few at a time, a clear message; a Cloudflare Worker is the fallback |
| The lock file format changes (it is `v0.0.3`) | read only versions we know, and say when we don't |
| GitHub adds this check itself | our record of past releases and tag moves still stands |
| People read "matches" as "safe" | the wording above, on every result |
| Hourly checks are skipped | EDU-180 and EDU-181; the page shows the time of the last check |
