# Alerts

After each tag check, a separate job tells people what moved.

| Where | What it gets | For |
|---|---|---|
| [Feed](https://eduardafa.github.io/action-watchdog/feed.xml) | moved and deleted versions | anyone |
| [Issues](https://github.com/eduardafa/action-watchdog/issues?q=label%3Aversion-moved) in this repository | the same, one issue per project | anyone; watch the repository to be notified |
| A private Discord channel | the same, plus short tags to review | the maintainer |

## Set up Discord
1. In Discord, open the channel's settings, then **Integrations → Webhooks → New Webhook → Copy Webhook URL**.
2. On GitHub, open this repository's **Settings → Secrets and variables → Actions → New repository secret**. Name it
   `DISCORD_WEBHOOK` and paste the address.
3. Under **Actions**, run **Send a test message to Discord**.

Anyone who has the address can post in the channel, so treat it like a password. If it leaks, delete the webhook in Discord
and make a new one. Without the secret, everything else still works.

## If something fails
The alert job turns red, and GitHub emails whoever last changed the schedule. An issue is opened even if Discord is down.
Running the job again doesn't repeat the issue, but may repeat the Discord message.
