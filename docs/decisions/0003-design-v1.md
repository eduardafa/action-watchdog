# 0003: Version 1 design

Status: accepted on 2026-12-29. Full design: [design-v1.md](../design-v1.md).

**Context:** both feasibility tests passed. Research then showed that the March 2026 Trivy attack moved tags and changed
only a shell script, which rebuilding can't detect.

| Decision | Other options | Why |
|---|---|---|
| Watch tags as well as rebuild | rebuild only | catches both known attacks, and is cheap |
| Watch 100 repositories of any type | the 50 JavaScript ones | Trivy's action isn't JavaScript |
| Check every hour | every 5 minutes; daily | Trivy lasted about 12 hours; daily is too slow, 5 minutes adds load |
| GitHub Actions and Pages | own server; cloud functions | free, public, and nothing to maintain |
| JSON files in git | PostgreSQL; SQLite | small data, and the history is a public record |
| Compare on a separate machine | same machine | a hostile build can't edit its verdict |
| Neutral statuses | a score or a safe/unsafe label | a match doesn't prove safety |
| Measure false alarms before alerting | alert from day one | false alarms would ruin trust |

**Consequences:** the service depends on GitHub, the platform it watches, and scheduled runs may be late.
