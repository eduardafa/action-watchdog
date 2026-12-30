# 0007: Say when the checks are late

- Status: Accepted
- Date: 2026-12-30

**Context:** GitHub skipped the first four scheduled tag checks. The first one ran at 03:34 UTC on 2026-12-30, almost
five hours after the last manual check. The page said "every hour" all that time.

| Decision | Options considered | Why |
|---|---|---|
| The visitor's browser works out how old the check is | write the warning when the page is built | if checks stop, the page isn't rebuilt either |
| Warn from two hours | one hour; six hours | one late run is normal, two missed ones are not |
| Show it on every page | home page only | people arrive on an action's page from search |
| "Aiming for a check every hour" | "regularly"; keep "every hour" | gives the goal without promising it |
| No warning without JavaScript | reload the page with a server | the last check time is still shown |

**Consequences:** a page left open doesn't update its warning until it is reloaded. An outside timer is still an
option if GitHub's schedule stays unreliable; decide after about a day of runs.
