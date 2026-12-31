# Action Watchdog

**Do popular GitHub Actions still run the code they were released with?**

[**See the live page**](https://eduardafa.github.io/action-watchdog/) · [Six attacks, replayed](https://eduardafa.github.io/action-watchdog/replay.html) · [What 461 rebuilds taught us](https://eduardafa.github.io/action-watchdog/releases.html)

<a href="https://eduardafa.github.io/action-watchdog/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/page-dark.png">
    <img src="docs/images/page-light.png" alt="The Action Watchdog home page: a search box, totals, and a list of actions with the status of their versions and compiled code">
  </picture>
</a>

## The problem

A workflow line like `uses: some/action@v1.2.3` runs someone else's code, often with access to your secrets. Two things can
go wrong without you noticing:

- **The version moves.** `v1.2.3` is only a label. Whoever controls the project can point it at new code. In March 2025,
  attackers did this to `tj-actions/changed-files`, used by more than 23,000 repositories.
- **The compiled file doesn't match the source.** Most JavaScript actions run a large generated file that few people read.
  Harmful code can sit there while the source looks clean.

Action Watchdog checks for both, and publishes what it finds.

## Results so far

| | |
|---|---|
| **1,003 projects watched** | Over 45,000 tags, compared with where they pointed at the last check |
| **Six real attacks replayed** | [Four raised alerts at the first check, two were flagged one check later](https://eduardafa.github.io/action-watchdog/replay.html) |
| **461 past releases rebuilt** | [68.5% identical, byte for byte; 90.5% ignoring formatting](https://eduardafa.github.io/action-watchdog/releases.html) |
| **Four projects with real gaps** | Some releases of `setup-r`, `azure/login`, `create-release` and `autograding` don't match their own source or lock file. None look harmful |

## How it works

```mermaid
flowchart TD
    T["Tag check<br>1,003 projects"] -->|"new or moved version"| B["Build from source<br>sandbox, no permissions"]
    T --> D[("Results in git")]
    B -->|"built files only"| C["Compare<br>on a clean machine"]
    C -->|"verdict"| V["Save<br>the only rebuild step that can write"]
    V --> D
    D --> P["Public page"]
```

When a version moves, it goes into a [feed](https://eduardafa.github.io/action-watchdog/feed.xml) and opens an issue in this
repository. See [alerts](docs/alerts.md).

There is no server and no database. It runs on GitHub Actions, keeps its data in git and publishes with GitHub Pages. The code
is TypeScript that Node runs directly, with no npm packages.

Checks are meant to run every hour, but GitHub sometimes skips scheduled runs. The page warns you when the last check is more
than two hours old.

## Building code we don't trust

Rebuilding means running strangers' code, so the design assumes any build could be an attack:

- **The build job has no permissions and no secrets,** and gets a new machine for each release.
- **Builds run in a sandbox** with an empty home folder and a cleared environment. The network is on only while dependencies
  install, and their install scripts are off.
- **The released file and the git history are deleted first,** so a build can't copy the answer from them.
- **The build's own claims are ignored.** Another machine downloads the release again and compares it with the built files.
- **It gets tested against itself:** a self-test adds a line to every release, and none of them may come out as a match.

Every action this project uses is pinned to a full commit, for the reasons above.

## What it can't do

- A match means the compiled file comes from its source. **It doesn't mean the action is safe.**
- It can't see changes from before it started watching a project, or a tag that moves and moves back between two checks.
- Only 50 projects are rebuilt. Many of the others have no compiled file.
- A build could still download its own released file while dependencies install.

A mismatch isn't an accusation: different tool versions are the usual cause. If something looks suspicious, the maintainer and
GitHub hear first, and details go public once they confirm or after 24 hours.

## Try it

You need Node 24 or later and git.

```sh
node replay/replay.ts            # replay the six attacks, takes a few seconds
node page/build.ts site          # build the public page into ./site
node --test watch/watch.test.ts  # test the tag check
```

Rebuilding a release also needs Linux and `bwrap`.

| Folder | What it does |
|---|---|
| `watch/` | Checks tags and decides which changes matter |
| `rebuild/` | Builds releases from source and compares them |
| `replay/` | Runs real attacks through the tag check |
| `check/` | Finds every action a repository uses, also inside other actions, gives our verdict on each, reads lock files, and shows which jobs can reach secrets. It runs in the visitor’s browser (`page.js`) or in a terminal (`find.js`). Part of [version 2](docs/design-v2.md) |
| `usage/` | Which action versions 100 well-known repositories use, so that we rebuild those first. The rules are in [the plan](docs/usage-plan.md) |
| `alerts/` | Tells people when a version moves |
| `page/` | Makes the public page |
| `timer/` | Starts the hourly checks on time from Cloudflare, because GitHub skips many of its own |
| `docs/` | [Design](docs/design-v1.md), [every decision and its alternatives](docs/decisions/README.md), and [the first experiment](docs/experiment-rules.md) |

The scripts in the top folder belong to the first experiment. The rebuild service shares some of them.

## License

[MIT](LICENSE)
