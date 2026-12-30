# 0010: Six attack replays instead of one

- Status: Accepted
- Date: 2026-12-30

**Context:** one replay that we chose ourselves proves little. Six attacks have enough public evidence to replay.

| Decision | Options considered | Why |
|---|---|---|
| Include attacks we expected to do badly on | only the ones that raise alerts | `reviewdog` and `xygeni` moved only a short tag, our weakest case |
| Tags from before the attack come from Software Heritage | today's tags for all; pins found in other projects | dated and independent. Three of six are archived; the page says which |
| Leave out `actions-cool` (two actions) | invent the earlier commits | their repositories are gone and no copy was found |
| Leave out `Checkmarx/ast-github-action` | include it | one bad tag was confirmed, the rest were guessed |
| Don't change the watcher after seeing the results | alert on every short tag that moves | that would fit the rules to the test, and short tags move with every normal release |
| Say that we watch only two of the six | leave it out | it is the most important limit |

**Known limits:** for `kics` only the 8 tags that exist today are replayed, out of 35 that moved. `trivy-action` was archived
a month before its attack, so two later versions are missing. `v0.0.10` is in the archive but not in the report's list, so it
stays put. For `xygeni`, `v5` is assumed to have pointed at v5.38.1, where the maintainers put it back.
This replaces the single replay in [0008](0008-replay-and-write-up.md).
