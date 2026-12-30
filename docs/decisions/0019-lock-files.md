# 0019: Reading lock files

- Status: Accepted
- Date: 2026-12-30
- Issue: EDU-182 in Linear

GitHub's [lock files](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles) decide which commit
really runs, but not whether that commit is good. We read the lock file, then give our verdict on the locked commit.

| Decision | Options considered | Why |
|---|---|---|
| For a locked workflow, open and judge the locked commit | judge the tag, and mention the lock | the locked commit is what GitHub runs, even after the tag moves |
| Something the lock file doesn't list goes under problems: "GitHub refuses to run it". It keeps its normal verdict | a new verdict; ignore it | GitHub's documentation says the job fails. The verdict still helps before someone locks it |
| For a called workflow in another project, read that project's lock file | say "not covered" and stop | GitHub does this, and real job logs confirm it |
| The call itself is "not covered" when it can change | leave it out | lock files don't hold calls to other workflows, or container images. Someone with a lock file may think they do |
| Read formats `v0.0.2` and `v0.0.3` | also `v0.0.1`; try any version | the two are written the same way. All 32 real files we found use `v0.0.3` |
| If any part of the lock file is wrong, use none of it, look at the tags and say so | use the parts that work | half a lock file could make something look protected when it isn't |
| Say nothing is missing inside a `./` action whose code we can only guess | report it | a wrong "GitHub refuses to run it" would look like a fact |

**Tested** against GitHub's own job logs, which name every action and commit they download. In 32 projects with a lock file we
checked 565 downloads from locked workflows, and all are explained:

| Downloads | How we got the same commit |
|---|---|
| 511 | the workflow's own entry |
| 39 | the project's own code, which needs no entry |
| 8 | the lock file of the project whose workflow is called |
| 7 | the entry of another workflow in the same project |

A separate reader written in Python agreed on all 174 workflow entries. Ten projects without a lock file get exactly the same
answer as before. Chrome and the command line agree.

**Found:** the 32 projects lock 137 different actions. None is known bad, moved, or different from its source. We can say that
39 match their source, 40 are known releases we haven't matched, 29 have no compiled file, 2 aren't recognised and 27 are
from projects we don't watch.

**Not covered:** at run time GitHub also checks that the commit belongs to the named tag or branch, and that the project behind
the name is still the same one. We don't repeat those checks. No real project we found had a missing entry, so that message
is tested only with made-up files.
