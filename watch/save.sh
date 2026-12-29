#!/bin/sh
# Commits what the watcher saw. When only the check time changed, commits once a day: that keeps the
# history readable, and stops GitHub turning the schedule off after 60 days without activity.
set -eu
state=watch/data/state.json
git add watch/data
day() { sed -n 's/^ "checked": "\(.\{10\}\).*/\1/p'; }
last=$(git show "HEAD:$state" 2>/dev/null | day || true)
if git diff --cached --quiet -I '^ "checked":' && [ "$last" = "$(day < "$state")" ]; then
  echo 'nothing new to save'
  exit 0
fi
git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -qm "Tags as of $(date -u '+%Y-%m-%d %H:%M') UTC"
git push -q
echo saved
