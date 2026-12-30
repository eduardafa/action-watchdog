# 0009: An outside timer

- Status: Accepted, not switched on yet
- Date: 2026-12-30

**Context:** in its first seven hours, GitHub ran one scheduled tag check out of seven due.

| Decision | Options considered | Why |
|---|---|---|
| Cloudflare Worker | a server; a free cron website; Google Cloud Scheduler | free, no server, and the key isn't handed to a small unknown company |
| It only starts the workflows | move the checks to Cloudflare | the work, results and logs stay public on GitHub |
| It starts the rebuild too | tag check only | the rebuild has the same schedule problem |
| Keep GitHub's schedule as a backup | turn it off | an extra check does no harm, and an expired key doesn't stop everything |
| Key with *Actions: write* on this repository | *Contents: write* and `repository_dispatch`; a GitHub App | the first could change code; the second is more work for the same access |
| No public web address | an address to start it by hand | nobody else can trigger it |
| Try three times, but not when GitHub refuses the key | once; keep trying | short outages pass, a bad key doesn't fix itself |

**Consequences:** the key expires after at most a year and must be replaced by hand. The page's two-hour warning is the
only alarm until alerts exist.

## Update, 2026-12-30: we need it
The rule (EDU-180) was to keep GitHub's schedule if at least 20 of 24 hourly checks ran, with no gap over 3 hours. By 16:59
UTC it had started 2 of about 18, with a gap of 8 hours 25 minutes, so the rule can no longer be met. The Cloudflare timer
will be switched on (EDU-181). GitHub's schedule stays as a backup.
