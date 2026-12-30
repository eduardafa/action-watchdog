# 0015: Reading workflows

- Status: Accepted
- Date: 2026-12-30
- Issue: EDU-172 in Linear

| Decision | Options considered | Why |
|---|---|---|
| Copy the `yaml` package unchanged, version 2.9.1 | bundle it into one file; js-yaml | anyone can compare it with npm, and a test fails if a byte changes; it also gives line numbers and reads past mistakes. The cost is 74 small files |
| Plain JavaScript | TypeScript, as elsewhere | the same files run in the browser with no build step |
| Read only the places where GitHub allows `uses:` | search for the word anywhere | comments, scripts and inputs can contain it too |
| Report a `uses:` found anywhere else | ignore it | GitHub adds new syntax, and a silent miss would mean a wrong "all fine" |
| Call `v4` a "short version" and `main` a "branch or named tag" | say which it is | the name alone doesn't tell, and asking GitHub costs a request |
| Keep `./` and `$/` apart | treat both as "local" | `$/` always means this commit; `./` is whatever is on the machine at that moment |
| Skip container images set with `container:` or `services:` | include them | they aren't actions; worth its own decision later |

**Tested** against a separate reader (Python's) on 124 repositories with workflows: 1,485 files and 9,981 `uses:` lines, with the same
answer for every one. That test found two forms the first version didn't know: `$/`, which GitHub added in July 2026, and
`$/` alone. Checking GitHub's documentation for `$/` turned up a third, `parallel` steps. It also ran in Chrome under a
strict security policy.
