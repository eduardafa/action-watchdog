# 0002: How past releases are tested

**Context:** the 50-action test showed rebuilding works on current releases, not how often mismatches happen.

| Decision | Other options | Why |
|---|---|---|
| 10 previous versions per action | all 3,107; one year's worth | about an hour, and no single project dominates |
| Up to three automatic attempts | one attempt; hand-made fixes | old releases need other Node versions; a match can't be luck |
| Only byte-for-byte counts toward 60% | count whitespace-only too | the stricter number is easier to defend |
| Keep the score when my script was wrong | rescore `setup-bun` | rules were fixed beforehand; the correction is reported separately |
| Share downloads within one repo only | one shared cache; none | faster, and one project can't affect another |
| Read settings from each release | GitHub API; today's settings | old releases differ, and it avoids API limits |

**Consequences:** a real service must choose lock files better and needs a reviewer for `different` results.
