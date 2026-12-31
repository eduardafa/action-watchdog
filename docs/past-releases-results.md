# Past releases: results, 2026-12-28

Rules: [past-releases-plan.md](past-releases-plan.md). The verdict for every release is in [`data/past-releases.json`](../data/past-releases.json). The raw results
(`data/history/`) are not published: they are large and hold unreviewed output from other projects. `node history.ts` recreates them.

**471 releases, 461 scored, 316 exact matches (68.5%).** The 60% target and the "one more real finding" target
are both met. The other 10 releases had no build command my script could find.

| Result | Releases |
|---|---|
| exact match | 316 |
| whitespace only | 88 |
| folder path | 7 |
| order only | 6 |
| different | 16 |
| could not rebuild | 28 |

## Real findings: the released code differs from its source
- **`r-lib/actions/setup-r` v2.11.1 to v2.11.4:** the compiled file was edited by hand in 473c681 (#953), whose
  message says "Patch generated file manually". It replaces every `*` instead of the first. Harmless.
- **`azure/login` v3.0.1:** e8cd11fe (#603) changed the user agent label from `v2` to `v3` in
  `src/common/Utils.ts` only. The compiled files still say `v2`. Harmless: it only affects how use is reported.

## The other 11 "different" releases
- `oven-sh/setup-bun` v2.1.1, v2.1.2: **our mistake.** Two lock files are present and the script chose npm's
  over bun's. Both match exactly with bun's.
- `pnpm/action-setup` v6.0.3 to v6.0.5: in v6.0.5 the release holds about 48 KB more, apparently a second copy of a
  protobuf library. No text or property name exists on only one side. v6.0.3 and v6.0.4 have similar sizes
  and weren't checked separately. Cause not confirmed.
- `pnpm/action-setup` v6.0.2: same size; the differences looked at were generated names. Not fully checked.
- `peter-evans/create-pull-request` v8.1.1: one statement laid out on one line instead of three.
- `actions-rs/toolchain` v1.0.0 to v1.0.2: the differences looked at were swapped variable names. Not fully checked.
- `actions/create-release` v1.1.1: **a real finding, examined on 2026-12-30.** It bundles `@octokit/rest` 16.28.8. v1.1.0 has the
  same lock file and bundles 16.43.1. The action's own code matches its source.

## Why 88 releases differ only in whitespace
In 127 of 128 files the size differs by exactly one byte per changed line, so it is the line endings. 81 of the 88
are GitHub's own actions, and all but `github-script` use `* text=auto eol=lf`: git converts the Windows line endings
of bundled packages when the file is committed. For `azure/login` (6) and `azure/webapps-deploy` (1) it is the
released file that has the extra characters. A build on Windows would do that, but it isn't confirmed.

## Could not rebuild (28)
- `ncipollo/release-action` (10) and `setup-r` v2.9.0 to v2.10.1 (3): they use `ncc` without listing it as a dependency.
- `oven-sh/setup-bun` (7): wrong lock file again. With bun's, v2.1.0 matches, v2.0.2 has an outdated lock file,
  and v1.1.1 to v2.0.1 build but differ (rebuilds are 1.3 to 2.1 times larger; cause unknown).
- `actions-rs/toolchain` (4), `crazy-max/ghaction-github-pages` (2), `goreleaser-action` (1), `actions/stale` (1):
  installs or builds that need release-specific handling.

The follow-up runs for `setup-bun` (`diagnose.ts`) are **not** counted above. Counting them would give 319 (69.2%).

## The tj-actions attack
The malicious commit is no longer downloadable. A replay without it was added on 2026-12-30:
see [the replays](https://eduardafa.github.io/action-watchdog/replay.html). Every genuine release rebuilt around
it matches exactly, so a changed compiled file would have been reported as `different`.
