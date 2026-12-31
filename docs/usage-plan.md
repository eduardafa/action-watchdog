# Which action versions do people use? The plan

Written on 2026-12-31, before the first run.

**Question:** which versions of JavaScript actions should we rebuild first, and what share can we answer today?

## Choosing repositories
- Ten languages: JavaScript, TypeScript, Python, Go, Rust, Java, C++, C#, PHP, Ruby.
- In each, go down GitHub's list by stars. Skip archived repositories, ones with no push since 2026-10-01, ones whose
  workflows use no outside action, and a second one from the same owner.
- Three go to the measured group, then one to the reserve, until there are 10 and 3.
- A repository we used while building the checker (`usage/seen.json`) never goes to the reserve.

That gives **100 measured** and **30 in reserve**. We don't look at the reserve's results until the final test (EDU-178).

## Measuring
- Check each repository as the page does, with lock files and actions inside other actions.
- Count JavaScript actions once per project, folder and commit. "Used by" counts repositories, not lines.
- **Answered** means we have a rebuild result, "matches" or "differs". "Known release" isn't enough.
- Report two shares: of all different versions, and of all uses (each repository counts a version once). The 70% target is
  the first one, as in the design.

## What it can't tell us
Popular repositories aren't typical: they pin more and update sooner. The order within the list matters more than the exact shares.
