# 0005: How releases are rebuilt on GitHub

- Status: Accepted
- Date: 2026-12-29

**Context:** builds run strangers' code, so the machine that builds can't be trusted to report its own result.

| Decision | Options considered | Why |
|---|---|---|
| Three separate jobs: build, compare, save | one job; two jobs | only `save` can write, and it never touches files from a build |
| Remove `.git` before installing | keep it; hide only the output folder | history contains the released file, so a build could copy it |
| The build machine guesses, the clean one decides | upload every attempt | the guess only decides whether to try again |
| Choose between two lock files by the tool the project uses | fixed order; hand-written list | fixed order was wrong for `setup-bun` |
| Turn off Ubuntu's sandbox restriction on the build machine | load an AppArmor profile; use Docker | one line, on a machine that is thrown away |
| Hourly check of the watcher's log | start a rebuild from the watcher | no extra permissions, and a missed run catches up by itself |
| At most 20 releases per run: each action's newest, plus changes from the last 7 days | no limit | a mass tag move shouldn't start hundreds of builds |
| Publish hashes and the kind of difference, not the diff | publish diffs | diffs are unreviewed |
| Watch only the 50 test actions for now | all JavaScript actions in the 100 | their build commands are known to work |

**Result:** 44 of 50 match on GitHub, the same 44 as locally. With a planted change, none of the 49 that build match.

**Known gaps:** a build with network access during install could download the released file. Install scripts are off,
but a package manager's own plugins still run. A build that escaped the sandbox could upload files under another
release's name; that can't change a verdict's inputs from the release side, but could make a match look wrong or
hide a difference.
