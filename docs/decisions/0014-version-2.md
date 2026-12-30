# 0014: Version 2

- Status: Proposed
- Date: 2026-12-30

| Decision | Options considered | Why |
|---|---|---|
| Lead with "is it the code that was released?" | a map of all actions; the attack replay | lock files made the map ordinary; nobody we found answers this |
| Run in the visitor's browser | Cloudflare Worker; GitHub Actions | no server, nothing to pay for, and we never learn what was checked |
| Download files from `raw.githubusercontent.com` | the GitHub API for everything | the API allows 60 requests an hour; one check could need more |
| Take a tag's commit from our records | ask GitHub each time | saves requests, and shows whether the tag moved; can be out of date, so the time is shown |
| Copy in the `yaml` package | write a small reader; load it from another site | a missed line would mean a wrong "all fine" |
| Read lock files | ignore them | they decide what really runs |
| Show exposure per job, not a score | a 0 to 100 score | a score hides what we can't see |
| Rebuild what people use | only new releases; every release | most missing answers are older versions |
| Replay button after launch | keep it as a milestone | it explains the risk but isn't what makes this different |
