# Hourly timer

GitHub starts scheduled workflows late, or not at all. This small Cloudflare Worker asks GitHub to start them on time:
the tag check at :05 and the rebuild at :25, every hour. GitHub's own schedule stays on as a backup.

It has no web address, so nobody can trigger it from outside.

## Set up
It takes about 10 minutes, and Cloudflare's free plan is enough.

1. **Make a Cloudflare account** at <https://dash.cloudflare.com/sign-up>, and confirm the email. Skip any offer to add a
   website.
2. **Make a GitHub key** at <https://github.com/settings/personal-access-tokens/new>:
   - Repository access: *Only select repositories*, then `action-watchdog`
   - Permissions: *Actions*, set to *Read and write*. GitHub adds *Metadata: read-only* itself. Nothing else.
   - Expiration: up to a year. Put a reminder in your calendar.

   Keep the page open: GitHub shows the key only once.
3. **Publish the timer** in your own terminal, from this project's folder:
   ```sh
   cd timer
   npx wrangler@4.177.0 login
   npx wrangler@4.177.0 deploy
   npx wrangler@4.177.0 secret put GITHUB_KEY
   ```
   - `login` opens your browser. Click *Allow*.
   - `deploy` should end by listing two schedules, `5 * * * *` and `25 * * * *`. If it asks to register a `workers.dev`
     name, say yes and pick any name. The timer still gets no web address.
   - `secret put` asks for the key. Paste it there, and nowhere else.
4. **Check it.** Cloudflare can take 15 minutes to start a new schedule. After the next :05, a run marked
   `workflow_dispatch` should appear in the repository's Actions tab.

## What the key can do
It can start, cancel and switch off workflows in this one repository, and delete their logs. GitHub has no narrower
option. It can't change code or reach other repositories. If it leaks, delete it on GitHub's token page.

## When it stops working
The public page warns when the last check is two hours old. The usual cause is an expired key: the Worker's logs then
say `GitHub answered 401`. Make a new key and run the last command again.

To remove the timer: `npx wrangler@4.177.0 delete`.
