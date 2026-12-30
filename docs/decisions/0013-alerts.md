# 0013: Alerts

- Status: Accepted
- Date: 2026-12-30
- Issue: [#1](https://github.com/eduardafa/action-watchdog/issues/1)

| Decision | Options considered | Why |
|---|---|---|
| Discord for private notifications | Slack; email | both chats are free, but Slack's free plan hides messages after 90 days |
| A Discord webhook | a bot | nothing to host, and it can only post in one channel |
| Short tags go to Discord only | public issues too; nowhere | two of six attacks moved only a short tag, but we don't know the false alarm rate yet |
| One issue per project, with later changes as comments | one per tag; one per check | the tj-actions attack would have opened 313 |
| A closed issue is never reused | reopen it | closing means someone looked; a new move needs a new look |
| More than 10 projects at once become one issue | open them all | that many is more likely our own mistake |
| Alerts run in a separate job | a step in the tag check | the job that writes to the repository never sees the Discord address, and the other can't push |
| Tag names appear only as plain text | normal text | names come from strangers and could mention people or add links |
| Alert now | wait for two weeks of false-alarm numbers | no false alarms so far, though from few checks; reversible |

**Tested** in a throwaway repository, `eduardafa/action-watchdog-test`: moving two versions opened one issue, a quiet check
added nothing, and a third move became a comment. The six replayed attacks give four issues and two review messages.
