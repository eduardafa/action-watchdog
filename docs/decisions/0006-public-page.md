# 0006: The public page

- Status: Accepted
- Date: 2026-12-29

| Decision | Options considered | Why |
|---|---|---|
| Plain HTML made by one script, no framework | Astro; React | 101 pages of text and tables; nothing to update later |
| What needs a look first, then by use | alphabetical; use only | a moved version must not hide in row 80 |
| Count only exact matches in the headline | add "except formatting" | the stricter number is easier to defend |
| An old result never speaks for a newer version | show the last result | four actions had a newer version than the one rebuilt |
| Each explanation covers one commit | one per action | the next release may differ for another reason |
| Search accepts a pasted `uses:` line | names only | that is what people have in front of them |
| Symbol and words for each status | color only | readable without telling colors apart |
| Escape every name, and block inline scripts | escape only | tag names come from strangers |
| Read the last check time from GitHub's run list | commit it hourly | keeps the history readable |
| Say on every page what a match doesn't prove | on the home page only | people arrive on an action's page from search |

**Consequences:** the page can be a few minutes behind the data. It has no history charts and no feed; the feed is
milestone 4.
