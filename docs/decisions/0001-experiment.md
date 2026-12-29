# 0001: How the 50-action experiment works

- Status: Accepted
- Date: 2026-12-28

| Decision | Options considered |
|---|---|
| Rank by public repos using the action (packages.ecosyste.ms) | GitHub stars, which measure fame more than use; a hand-picked list |
| One action per repo | Every sub-action, but CodeQL alone would take four places |
| Only compiled JavaScript | Docker and composite actions, which have different problems |
| The higher of "latest release" and the dataset's version | "Latest release" alone, which was wrong for CodeQL and Azure |
| Require a byte-for-byte match | Comparing after reformatting, which hides small changes. Could be a second level later. |
| Delete the main files before building | Building over them, where a build that does nothing looks like a match |
| Install scripts off, no network during the build | Running everything as the project does: more builds might work, but with more risk |
| `bwrap` sandbox | Docker (not installed); small VMs (stronger, and needed before running this as a public service) |
| Never give untrusted code a login | A GitHub token would have fixed `actions-rs/toolchain` |
| Don't use git on a folder after its build ran | Simpler code, but a build could plant harmful git settings |
| TypeScript run directly by Node, no dependencies | Rust or Go; a TypeScript build step |
| Results as JSON files in the project | A database, which the real service will need |
| Report first-try and final scores | Only the final score, which hides manual help |
