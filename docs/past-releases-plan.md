# Past releases: rules, written on 2026-12-28 before the run

**Question:** how often does released code really differ from its source?

**Which releases:** for each of the 50 actions, the 10 full versions (like v1.2.3) just below the one
already tested. Versions pointing at the same commit count once. Releases without a compiled file in the
repo are listed but not scored.

**How:** same sandbox and byte-for-byte comparison as before. Old releases need different commands and Node
versions, so each gets up to three automatic attempts and the best result counts. That is safe because an
exact match can't happen by luck. No hand-made fixes.

**Sorting the mismatches**, automatically first:

| Label | Meaning |
|---|---|
| whitespace only | the same apart from spaces at line ends and line endings |
| order only | the same lines in a different order |
| folder path | only embedded package details differ |
| different | anything else; reviewed by hand |

**What counts as a real finding:** released code with behavior its source doesn't have, or the reverse,
shown by the project's own commits. Different tool or dependency versions don't count.

**Separate case:** `tj-actions/changed-files`, attacked in March 2025. GitHub no longer serves the malicious
commit, so the test is whether the genuine releases around it match. If they do, the attack would have
stood out.

**Continue with the full service if** at least 60% of scored releases match exactly and there is at least
one more real finding like `setup-r`.
