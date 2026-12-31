# 0021: The "Replay the attack" button

- Status: Accepted
- Date: 2026-12-31

**Context:** a list of actions doesn't show why pinning matters. The button shows what a known kind of attack would do to
the repository on screen.

| Decision | Options considered | Why |
|---|---|---|
| Build it before launch | after launch, as planned | the rules it needs were ready, and the launch recording can show it |
| The attack moves every tag of one project | a bad new release; a stolen maintainer account | it is what happened to `tj-actions/changed-files`, and the files alone can answer it |
| Choose a project, not one action | one action | an attacker who can move tags can move them for the whole project |
| If nothing is hit, say what tags would have cost | say only "you're safe" | shows what the pins are worth |
| After pinning, count jobs still hit through other people's actions | say that pinning solves it | it doesn't always |
| The sentence appears at once, the jobs light up one by one | show the result after the animation | it can be read without the animation, which is off when "reduce motion" is set |
| A list | a drawn map | a list works on a phone and with a screen reader |

**Also fixed:** the page said a tag inside a repository's own local action couldn't be pinned by its owner. It can.

**Limits:** a branch counts like a tag. Code checked out by a step and run by path isn't counted. "Could leak secrets" means the job
names secrets in its file, not that an attack would succeed.
