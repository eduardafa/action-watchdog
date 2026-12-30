import type { Replay } from '../replay/replay.ts'
import type { Result } from '../rebuild/release.ts'

type Helpers = { h: (s: unknown) => string; github: (repo: string, sha: string) => string; source: string }

export function replayBody(replay: Replay, clean: Result, tampered: Result, { h, github, source }: Helpers): string {
  const hash = (r: Result) => r.files![0]
  return `<p class="back"><a href="index.html">All actions</a></p>
<h1>We replayed the tj&#8209;actions attack. The watchdog caught it.</h1>
<p class="lead">In March 2025, attackers broke into <span class="mono">${h(replay.repo)}</span>, used by more than 23,000 repositories, and pointed its versions at code that printed secrets into build logs. We gave our tag check the same change.</p>
<p class="notice">This is a replay of a past attack, not a new warning. The project was cleaned up in March 2025, and <a href="a/${h(encodeURIComponent(`${replay.repo.replace('/', '__')}.html`))}">we watch it today</a>.</p>
<dl class="totals">
<div><dt>Alerts before the attack</dt><dd>${replay.before.alerts}</dd></div>
<div><dt>Alerts at the first check after it</dt><dd class="bad">${replay.attack.alerts}</dd></div>
<div><dt>Versions missed</dt><dd>${replay.versions - replay.attack.alerts}</dd></div>
</dl>
<section>
<h2>What the tag check saw</h2>
<p>All ${replay.tags} tags jumped to the same commit. ${replay.versions} are versions like v44.5.1, which should never move, so each raised an alert. The other ${replay.attack.normal} are tags like v44, which are meant to move.</p>
<table class="tags wide"><thead><tr><th scope="col">Tag</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>
${replay.examples.map((e) => `<tr><td class="mono">${h(e.tag)}</td><td>${github(replay.repo, e.from)}</td><td class="mono">${h(replay.commit.slice(0, 8))}</td></tr>`).join('\n')}
</tbody></table>
<p>The home page would have said: <span class="status bad">${h(replay.page)}</span></p>
</section>
<section>
<h2>What the rebuild saw</h2>
<p>The attackers changed only the compiled file, not the source. That is what our second check looks for. The harmful commit is gone from GitHub, so we added one harmless line to the compiled file of ${h(clean.tag)} instead.</p>
<dl class="hash"><dt>Our build</dt><dd class="mono">${h(hash(clean).rebuilt)}</dd><dt>Real release</dt><dd class="mono">${h(hash(clean).released)} <span class="status good">${clean.verdict === 'exact match' ? 'Matches' : h(clean.verdict)}</span></dd><dt>Altered</dt><dd class="mono">${h(hash(tampered).released)} <span class="status look">${tampered.verdict === 'different' ? 'Different' : h(tampered.verdict)}</span></dd></dl>
</section>
<section>
<h2>How soon would we have known?</h2>
<table class="tags wide"><thead><tr><th scope="col">Time (UTC)</th><th scope="col">What happened</th></tr></thead><tbody>
<tr><td>14 March, about 16:00</td><td>The attack starts</td></tr>
<tr><td><strong>14 March, 16:17</strong></td><td><strong>Our next check, if GitHub starts it on time</strong></td></tr>
<tr><td>14 March, 17:00</td><td>StepSecurity confirms that most versions are compromised</td></tr>
<tr><td>14 March, 20:52</td><td>The first public report on the project’s page</td></tr>
<tr><td><strong>14 March, about 21:00</strong></td><td><strong>Our next check, after a gap as long as the worst we’ve seen, almost five hours</strong></td></tr>
<tr><td>15 March, 14:00</td><td>GitHub takes the project down</td></tr>
</tbody></table>
</section>
<section>
<h2>What this doesn’t prove</h2>
<ul>
<li>We knew the answer when we built this. It shows the check works on this attack, not on every attack.</li>
<li>The “before” list is today’s tags whose commits are older than the attack. ${['v45.0.5', 'v45.0.6', 'v45.0.7'].join(', ')} are left out, because they were re-pointed during the cleanup.</li>
<li>We don’t send alerts yet, so someone would have had to look at this site.</li>
<li>The cleanup would also have raised ${replay.restored.alerts} alerts. The check sees that a version moved, not whether the move was good.</li>
</ul>
</section>
<section>
<h2>Sources</h2>
<ul>
<li><a href="https://github.com/advisories/GHSA-mrrh-fwg8-r2c3">GitHub’s advisory, CVE-2025-30066</a></li>
<li><a href="https://www.stepsecurity.io/blog/harden-runner-detection-tj-actions-changed-files-action-is-compromised">StepSecurity’s report and timeline</a></li>
<li><a href="https://unit42.paloaltonetworks.com/github-actions-supply-chain-attack/">Palo Alto Networks: how all the tags were moved</a></li>
<li><a href="https://github.com/tj-actions/changed-files/issues/2463">The first public report on the project</a></li>
</ul>
<p>Run it yourself: <span class="mono">node replay/replay.ts</span> in <a href="${source}">the code</a>. It takes a few seconds and downloads nothing harmful.</p>
</section>`
}
