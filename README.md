# Action watchdog (working title)

Do popular GitHub Actions really run the code shown in their source? Most JavaScript actions commit a
compiled file next to the source, and that file is what runs. This experiment rebuilds the 50 most used
ones and compares.

**Result: 44 of 50 match exactly.** See [the results](docs/results-2026-12-28.md) and [decisions](docs/decisions/README.md).

**Past releases: 316 of 461 match exactly (68.5%)**, with two more real source/release gaps. See [the results](docs/past-releases-results.md).

**[See how it handles replays of six real attacks](https://eduardafa.github.io/action-watchdog/replay.html)**, and
[what we learned from the 461 releases](https://eduardafa.github.io/action-watchdog/releases.html).
Run the replay with `node replay/replay.ts`, and its rebuild half with `sh replay/rebuild.sh`.

**Now:** building [version 1](docs/design-v1.md). The tag watcher in `watch/` works locally:
`node watch/watch.ts` to check, `node --test watch/watch.test.ts` to test.
`rebuild/` rebuilds new versions on GitHub; verdicts are in `rebuild/data/`.
`timer/` starts the hourly runs [from Cloudflare](timer/README.md), because GitHub often skips them.
`page/` makes the [public page](https://eduardafa.github.io/action-watchdog/): `node page/build.ts OUTDIR`.

Run it with `node rebuild.ts WORKDIR`. It needs Linux, Node 24 or later, and `bwrap`.

## Rules, written on 2026-12-28 before the first rebuild

**Which actions:** ranked by how many public repos use them, according to packages.ecosyste.ms. One per
repo, newest version, and only those that run compiled JavaScript stored in the release. See `select.ts`.

**How:** check out the released commit, delete the compiled files that run, install the locked
dependencies, and run the project's own build command (`recipes.json`). Install scripts are off, and the
build has no network.

| Verdict | Meaning |
|---|---|
| exact match | every file that runs is byte-for-byte the same |
| whitespace only | the same after ignoring line endings and spaces at the end of lines |
| different | the build worked, but a file that runs isn't the same |
| not rebuilt, build failed, install failed | no comparison was possible |

**First-try and final results are reported separately.** If a build needs a fix, such as another Node
version, the fix goes in `recipes.json` and the first-try result stays on record.

**Go or no-go:** continue if at least 25 of 50 match exactly and most of the rest can be explained.

**A mismatch is not an accusation.** Different tool versions are the usual cause. The page states bare facts
right away, such as "tag moved". Any suspicion goes privately to the maintainer and GitHub, with details public
once they confirm or after 24 hours.
