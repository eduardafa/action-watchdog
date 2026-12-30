# 0017: A verdict for each action

- Status: Accepted
- Date: 2026-12-30
- Issue: EDU-174 in Linear

| Decision | Options considered | Why |
|---|---|---|
| One small file per project, plus an index of names | one big file; ask for every project and expect errors | a visitor loads only what they need, and "not watched" is never confused with "didn't load" |
| The worst fact wins: known bad, moved, differs, matches, then the rest | show all of them | one clear answer per action |
| Four extra statuses: your own code, container image, depends on the running job, could not check | fit them into the eight planned | each of those would have been untrue for them |
| "Nothing to rebuild" only for a commit that is a known release | for any action without a compiled file | a readable file at a strange commit is still a strange commit |
| Following a short tag such as `v4` to moved code also says "tag moved" | only the version that moved | an attacker can move both |
| Someone pinned to the commit from before the move keeps the original result | flag everyone who uses that version | their code didn't change |
| A commit that only a tag like `v17` points at is "not recognised", with that reason | call it a release | some projects release that way, but one of the six replayed attacks moved only such a tag |
| "Known bad" uses the commits of the six replayed attacks | a public vulnerability database | each has a source, and is already tested. More can be added |
| Correct three `setup-bun` results | publish the original score | we used the wrong lock file, and they match with the right one. The original score is kept |
| Results we have an explanation for say so | show them as "under review" | the explanations were already public |

**Tested** on 124 repositories against a separate version written in Python: 15,373 answers, all the same. All 91 commits
from the six attacks are called known bad. The 21 pinned commits (18 different ones) we didn't recognise were checked on
GitHub, and none is an exact version.

**Found:** of 648 different JavaScript actions and versions, 200 match their source (31%) and 2 differ for a known reason.
For 311 we know the release but have no matching build, 105 aren't watched, and 30 aren't on a version we know. Answering more of these is milestone 3.
