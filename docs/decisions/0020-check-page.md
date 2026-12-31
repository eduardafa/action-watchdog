# 0020: The page that checks a repository

- Status: Accepted
- Date: 2026-12-31

**Context:** the checking code could only be run from a terminal. The page has to give an answer that a visitor understands
without help, and must not make "we don't know" look like good or bad news.

| Decision | Options considered | Why |
|---|---|---|
| A page of its own (`check.html`), with the box also on the home page | replace the home page; a box on the home page only | results are long, and the home page still answers its own question |
| The worst finding is the headline | a score; a grade; only counts | a score hides one attacked action among forty good ones |
| Always say how many we can't answer for, in the same place | put it at the end | it is often a large share, and hiding it would mislead |
| Green only when everything was read and is a known release | green when nothing bad was found | "nothing found" isn't "all known" |
| "Under review" is a finding, "explained" isn't | treat both the same | for one of them we know why |
| Show five jobs and fold the rest | show all; a table | some repositories have more than a hundred jobs |
| Suggest a ready line to paste only for a release we know | suggest the tag's current commit for everything | a pin to a commit we can't name could fix a bad one in place |
| Never suggest a pin for a moved, attacked or unexplained version | suggest it with a warning | people copy the line and skip the warning |
| Don't tell a repository to pin its own code | list it like the others | the same people control both |
| Run the check when a shared link is opened | wait for a click | the link says "this result"; it costs the visitor one GitHub request |
| Move the keyboard focus to the answer | leave it in the box | screen readers then read the answer first |
| Only this page may contact GitHub | allow it on every page | the other pages don't need it |
| `cli/cli` as the example | our own repository; several examples | real, well known, and shows both answers we have and answers we don't |

**Checked:** the wording has its own tests. In Chrome: real repositories, a phone-sized window, the keyboard alone, every error
message, hostile names in a workflow, and a second check started before the first one ended. Attacked, moved and mismatched
actions were only tried with made-up data, because no repository we checked had one.

**Not checked yet:** whether someone who hasn't seen the project can explain their result.
