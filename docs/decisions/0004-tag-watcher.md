# 0004: How the tag watcher judges changes

- Status: Accepted
- Date: 2026-12-29

**Context:** the 100 repositories have 7,759 tags with mixed naming, so "a version tag moved" needs a precise meaning.

| Decision | Options considered | Why |
|---|---|---|
| Any tag containing `x.y.z` is a version | only plain `v1.2.3` | betas and `setup-chrome-v1.0.0` shouldn't move either |
| `v0.1` is a version unless `v0.1.0` exists | always a short tag | 83 such tags in the survey have no `x.y.z` behind them |
| Judge a tag by the list from before the change | the current list | adding `v0.1.0` would otherwise excuse moving `v0.1` |
| Named tags are recorded, not alerted | alert on all | `taiki-e/install-action` has over 100 tool names as tags |
| Remember deleted tags | forget them | attackers deleted and recreated `setup-trivy` tags |
| Short tags get one more check | review at once | projects may move `v1` just before publishing the version |
| Unreachable means "no news" | treat as deleted | an outage would raise thousands of false alerts |
| Save hourly only if something changed, else daily | commit every run | readable history that still keeps the schedule alive |
| Test before every run | only when code changes | takes two seconds, and a broken watcher looks like a quiet one |
| Publish without raw build logs and diffs | publish everything | large, unreviewed, and contained local paths |

**Known gaps:** tags moved before the first look; a tag moved and moved back between two checks; attackers who
publish a *new* version instead (that is what rebuilding is for); named tags like `latest`; branches used as versions.
