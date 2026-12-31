# The final test: rules

Written on 2026-12-31, before checking any of these repositories. A rule changed later must be marked, with the date and why.

**Question:** does version 2 give correct answers on repositories we never used while building it?

## Which repositories
- **20 from the reserve** in `usage/repos.json`: the first two of each of the ten languages. If one is gone or no longer has
  workflows, the third takes its place.
- **Our own repository**, reported apart from the 20.
- **Lock files:** if fewer than two of the 20 have one, add two from the projects we watch, picked with
  `sort -R --random-source` seeded with this file. They are reported apart too, because we used lock files from those
  projects while building.

These are popular repositories. The result says little about small ones, and the write-up must say so.

## What is checked
Save the commit of each repository first, so that both sides look at the same files.

| Target, set in the design | How the truth is found | A failure is |
|---|---|---|
| Every `uses:` line is found | search the files for `uses:` as plain text, then read every line we didn't report | a line GitHub would run that we neither list nor report as unreadable |
| No wrong verdict | ask GitHub which commit each tag names, and compare with our record. For "matches", compare the fingerprint with the released file. Read every "known bad", "moved" and "differs" by hand | a verdict that is wrong for that commit. "We can't answer" isn't wrong, but it is counted |
| No wrong statement about a job | read the workflow by hand for up to 10 jobs per repository: the 5 we list first, and 5 picked at random from the rest | saying a job can do something it can't, or leaving out something it can |

Also compare with GitHub's own logs, where a recent run is available: they name every action GitHub downloaded.

A tag that moved between our check and the test isn't a failure if the page showed the time of our last check.

## Scoring
- The **first try** is published as it is, even if it is bad. After fixes, a second score is published next to it.
- One failure in any target means that target wasn't met. There is no overall score.
- We also publish how many actions we couldn't answer for.

## Target for rebuilds (EDU-183)
A rebuild result for 70% of the different versions of JavaScript actions in the 20 repositories. The share of all uses is
published next to it. The target stays the first one, because that is what we set before measuring.

## If we find a real problem
Tell the maintainers privately, and don't name the repository in the write-up.
