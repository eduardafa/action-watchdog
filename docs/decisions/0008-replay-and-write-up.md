# 0008: The attack replay and the past-release write-up

- Status: Accepted
- Date: 2026-12-30

**Context:** a watchdog that has caught nothing is hard to show. The March 2025 attack on `tj-actions/changed-files`
is well documented, but its malicious commit is gone from GitHub.

| Decision | Options considered | Why |
|---|---|---|
| Serve a fake tag list to the unmodified watcher | test repositories with new commits; edit the saved state | the real commit ID can be used, and nothing in the watcher is special-cased |
| Never fetch or recreate the malicious code | rebuild it from the reports | the tag check doesn't need it, and publishing it would be wrong |
| "Before" is today's tags with commits older than the attack | an archived tag list; all of today's tags | no archive found; v45.0.5 to v45.0.7 were re-pointed later, so they are left out |
| Move every tag | move most of them | Palo Alto Networks reports all; StepSecurity says "most" |
| A harmless extra line stands in for the changed compiled file | skip the rebuild half | it shows the second check, and the page says it is a stand-in |
| Show the best and the worst arrival time | the best only | GitHub has already left a gap of almost five hours |
| Tests fail if the replay no longer gives the published numbers | a one-off screenshot | the claim stays true as the code changes |
| Keep 68.5% as the headline | 69.2%, after fixing our lock file mistake; 90.5%, with formatting | the score was set by rules written beforehand |
| Publish a verdict per release, not the raw output | everything; totals only | anyone can check the numbers, and raw logs aren't reviewed |
| Links use a project's new name, listed by hand | ask GitHub on every publish | one of 100 projects has a broken old address |

**How sure the "before" list is:** 35 pinned commits found in public workflows agree with today's tags, 20 of them for
exact versions up to v45.0.4. Two of those versions also appear with another commit in a few workflows, where the version
is only a comment and may be wrong.

**Consequences:** cleaning up an attack also raises alerts, because the check can't tell a good move from a bad one.
`page/renamed.json` needs a line when another project moves.
