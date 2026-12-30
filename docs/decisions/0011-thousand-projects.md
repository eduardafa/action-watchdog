# 0011: Watch 1,000 projects

- Status: Accepted
- Date: 2026-12-30

**Context:** the six replays showed that we watched only two of the attacked projects. A check of 1,003 projects and 45,532
tags took 44 seconds on a laptop, with none unreachable.

| Decision | Options considered | Why |
|---|---|---|
| The same ranking as before: how many public repositories use it | stars; marketplace lists | it gives the first 100 again, in the same order |
| Add past victims outside the top 1,000 | ranking only | three projects; whoever was attacked once may be again |
| Say on the page that they were added afterwards | "we watch all six" | adding them later proves nothing about the next attack |
| One entry per real repository | one per name in the ranking | 15 names were old names of a project already listed |
| Skip projects that are gone or have no tags | keep them as unreachable | 7 are gone, including two attacked `actions-cool` projects; nothing to watch |
| Keep archived projects | drop them | 91 are archived but still used, and a tag can still be moved after a takeover |
| Rebuilds stay at 50 | rebuild more | each one needs its own recipe |
| Record when each project was first seen | one start date | "nothing changed since" must be true for each project |

**Consequences:** the state file grows from 0.5 to 2.8 MB, and there will be something to save in most hours, so the history
grows faster. False alarms become more likely, which is what the two-week test should measure. `node watch/select.ts` rebuilds
the list; a project that drops out is no longer watched.
