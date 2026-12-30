# The first experiment: rules

These are the original rules for rebuilding the 50 most used actions, moved here from the README on 2026-12-30.
The results are in [results-2026-12-28.md](results-2026-12-28.md). To repeat the experiment, run `node rebuild.ts WORKDIR`
from the top folder.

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
