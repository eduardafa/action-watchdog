# 0022: Rebuilding the versions people use

- Status: Accepted
- Date: 2026-12-31

**Context:** 100 well-known repositories use 467 different versions of JavaScript actions, 1,331 uses in all. We had a rebuild
result for 146 versions (31%), which cover 816 uses (61%). 304 of the versions are used by one repository only. How the repositories
were chosen is in [the plan](../usage-plan.md).

| Decision | Options considered | Why |
|---|---|---|
| The hourly rebuild also takes four used versions, most used first | a separate workflow; all at once | same sandbox and checks, and it can't crowd out new releases |
| Rebuild again on GitHub what the trial already matched | publish results from a laptop | anyone can see the run that made each result |
| Try a used version once, even if it fails | retry each hour | a version that can't be rebuilt would block the queue |
| Let the script guess the build command, and write steps only when it can't | steps for every project | in the trial it was right for 53 of 59 versions without steps |
| Keep the 70% target on different versions, and show both shares | switch to uses, which already looks better | the target was set before we measured |
| Projects where we rebuild only used versions say "Some versions" | count them with the 50 | we don't promise to check their new releases |
| Repositories we used while building never go into the reserve | choose the final 20 later | the final test should be on repositories we haven't seen |

**Trial on a laptop, 102 versions:** 84 matched on the first try. Eight more matched after a fix: the guesser took `build.json` for a script
called `build.js`, didn't know `pack` or `tsdown`, and two parts of `gradle/actions` needed the steps of a third. That makes 92.

The other ten:
- 3 came out different: two old versions of `pnpm/action-setup` and one of `actions-ecosystem/action-remove-labels`. For the
  first, the compiled file has other TypeScript helpers than ours, so another compiler setting or version is likely. Not confirmed.
- 1 failed to build.
- 6 have nothing we can build: the release holds only the compiled file, or hand-written code with its dependencies.

**Expected:** once GitHub has repeated the trial, 241 versions (52%) and 1,087 uses (82%). Another 124 versions haven't been tried. The target
needs 86 of them to work.

**Limits:** popular repositories aren't typical. `usage/versions.json` is a snapshot, so repeat `node usage/measure.ts` now and then.
72 versions come from projects we don't watch, and those stay unanswered.
