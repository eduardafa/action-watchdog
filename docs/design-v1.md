# Version 1 design

Status: approved on 2026-12-29. The tag watcher (milestone 1) is built and tested locally; its two-week run started the same day and ends on 2027-01-12. Milestone 2 passed its test on 2026-12-29: 44 of 50 match on GitHub, and no planted change does.

## What it does
A public page that answers two questions about popular GitHub Actions:

1. **Did a published version change?** A tag like `v1.2.3` should never point at new code.
2. **Does the compiled file match its source?** Only for actions that ship one.

The first question is new. The two best-known attacks both moved existing tags:

| Attack | What changed | Tag check | Rebuild check |
|---|---|---|---|
| `tj-actions/changed-files`, March 2025 | most tags moved to one malicious commit | would catch | very likely, if the compiled file was changed |
| `aquasecurity/trivy-action`, March 2026 | 75 of 76 tags moved; only `entrypoint.sh` edited | would catch | **would miss: nothing is compiled** |

Rebuilding still matters: it is the only check here for a *new* release that hides code in its compiled file.

## What already exists
- [GitHub Threat Detector](https://github.com/supplychain-labs/github-threat-detector) (20 stars) detects tag
  changes, among 33 rules. You run it yourself, with PostgreSQL, on repositories you choose.
- [reproducing-actions](https://github.com/ericcornelissen/reproducing-actions) and
  [action-dist-verify](https://github.com/typesafe-docs/action-dist-verify) rebuild actions, but don't watch tags.
- [Immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)
  stop tags moving, but each project has to turn them on.

What I haven't found is one public place that does both checks for popular actions with no setup.

## How it works

    every hour                    for each new or moved version
    watch  ───────────────────►   build  ──►  compare  ──►  publish
    list all tags, compare        runs their   clean         writes JSON,
    with the last list            code         machine       updates the page

Everything runs on GitHub Actions in one public repository. Standard runners are free there, and the page is
GitHub Pages. No server and no database.

### Watch
`git ls-remote` lists every tag without the GitHub API. For the 50 test actions: 3,648 tags in 2.3 seconds.

| Event | Result |
|---|---|
| New full version (`v1.2.3`, or `v0.1` if there is no `v0.1.0`) | rebuild |
| Full version moved or deleted | **alert**, and rebuild if moved |
| Short tag (`v1`) moved to a full version's commit | normal, recorded |
| Short tag moved anywhere else | wait one more check, then review |
| Named tag (`latest`, `zola`) moved | recorded only |

Of 277 short tags today, 6 point outside a full version's commit, so the last rule should be quiet. How often full
versions move for innocent reasons is **unknown**. Milestone 1 measures it before anyone is alerted.

The first list is trusted as it stands: a tag moved before we started watching won't be noticed.

### Build and compare
Uses `lib.ts`, with these changes from the experiments:
- **Build and compare on separate machines.** The build hands over only the files it made. A clean machine
  downloads the release again and compares, so a hostile build can't edit its own verdict.
- **Remove `.git` before building.** Otherwise a build could copy the released file out of git history and fake a match.
- **Pick lock files by how the project builds.** This is what went wrong with `setup-bun`.

Rebuilds took 26 seconds at the median and 165 at most.

### Publish
One JSON file per release and one with all current tags, committed to the repository. Git history then doubles as a
public record of what we saw and when. The page has a list of actions, a page per action, and a search box.
Every page shows when the last check ran.

## Safety
- The build job runs strangers' code: no secrets, `permissions: {}`, a throwaway machine, and the `bwrap` sandbox.
- Only the publish job can write. It treats results as data: fixed format, size limit, escaped on the page.
- Our own workflows pin every action to a full commit.

## What a match does and doesn't mean
A match means the compiled file comes out of the project's own source and build commands. It doesn't mean the action
is safe. Not detected: malicious code in the source itself, malicious dependencies in the lock file, or anything
the action downloads when it runs.

## What the page says
| Status | Meaning |
|---|---|
| Matches | byte for byte |
| Matches except formatting | line endings, line order or embedded folder paths; the kind is named |
| Under review | differs, and nobody has looked yet |
| Explained | differs, with the reason and a link |
| Can't check | with the reason |
| Tag moved | old commit, new commit, time first seen |

The page states facts and never calls a project malicious. "Matches except formatting" matters: 101 of 461
past releases fall there.

## Milestones
1. **Watch.** Tag list and hourly job for the 100 most used action repositories of any type. *(1,003 since 2026-12-30, see decision 0011.)* *Done when* it has run
   for two weeks and we know the false alarm rate.
2. **Rebuild.** The three changes above, on GitHub's machines. *Done when* the 44 current releases that matched still do,
   and a planted change is reported as different.
3. **Page.** *Done when* someone can look up an action and understand its status without help.
4. **Alerts.** RSS feed and a GitHub issue per moved tag. *Done when* a moved tag in a test repository reaches the feed
   with no manual step.

**Not in version 1:** accounts, email, a badge, checking your own workflows, Docker actions, automatic explanations.

## Risks
| Risk | Plan |
|---|---|
| Ubuntu 24.04 can block `bwrap` | test first in milestone 2; load its AppArmor profile, or use Docker |
| GitHub delays or drops scheduled runs | show the last check time, and a warning once it is two hours old; run away from the top of the hour |
| Schedules stop after 60 days without repository activity | commit the check time daily |
| Too many false alarms | no alerts until milestone 1's numbers are in |
| Reviews pile up | "Under review" is an honest status; fix the most common causes first |

## When something looks like a live attack
Decided on 2026-12-29. The page shows the fact immediately ("tag moved", "under review"). Our suspicion goes
privately to the maintainer and GitHub. Details follow once they confirm, or after 24 hours.

## Sources
[Trivy attack, Snyk](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/) ·
[tj-actions, CISA](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066) ·
[tj-actions tags, SecurityWeek](https://www.securityweek.com/popular-github-action-targeted-in-supply-chain-attack/amp/) ·
[Schedule limits](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) ·
[Runner pricing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) ·
[Ubuntu and bwrap](https://etbe.coker.com.au/2024/04/24/ubuntu-24-04-bubblewrap/)
