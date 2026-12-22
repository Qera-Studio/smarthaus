# A package we use was just compromised

Security System §12 asks for this decision to be made before it is needed: this class of incident gives hours, not days.

## Standing controls

- **Install scripts do not run.** pnpm runs none except the allowlist in `pnpm-workspace.yaml`, which has one entry that builds (`@parcel/watcher`).
- **Three-day cooldown.** `minimumReleaseAge: 4320` means no install resolves a release younger than three days, and Dependabot waits the same (`.github/dependabot.yml`).
- **Lockfile everywhere.** Every CI job installs with `--frozen-lockfile`.
- **Shipped tree audited.** CI's `static` job fails on any high or critical advisory in production dependencies.
- **A bill of materials per run.** CI's `static` job keeps a CycloneDX SBOM of what it installed, with each package's licence, as the `sbom` artifact for 14 days. For an older commit, `pnpm sbom --sbom-format cyclonedx` at that commit writes the same.
- **Secrets are narrow.** Only the `delivery` CI job holds the Resend key; no job holds a deploy or publish token.

## When a compromise is announced

1. **Is it in the tree?** `pnpm why <package>` locally, and check each exact compromised version against the lockfile, not against `package.json` ranges: `grep -cE "^  '?<package>@<version>'?:" pnpm-lock.yaml` counts 0 when that version is absent. Run it once with a version the lockfile does hold, to see the pattern match.
2. **If it is not, stop.** Note the check and the date in the catch log.
3. **If it is:**
   - Pin a known-good version under `overrides:` in `pnpm-workspace.yaml`, where the patched transitive dependencies already are, with a comment naming the advisory. Reinstall, and open a PR. CI proves the build.
   - Assume every credential on any machine that installed the bad version is exposed: rotate the Resend API key (`docs/runbooks/rotate-resend-key.md`), the Worker's other secrets, the Cloudflare API token the deploy uses and any `wrangler login` on that machine, GitHub tokens, and anything else on that machine.
   - If the bad version ran in CI, rotate the repository secrets and review the Actions logs for the affected runs.
4. **Tell the client** if any credential that touches their data or their inbox was exposed. Legal System's breach clocks apply if personal data was reachable.

## Known advisories (2026-12-12)

`pnpm audit` reports six, all moderate; nothing high or critical, so CI's `--audit-level high` passes. Three are `glob` below 14.0.6, under Jest and Lighthouse CI, which run only in CI and never ship. Three are `css-what` below 8.1.0, under `sanity` and `next-sanity`: the ones `pnpm audit --prod` reports, reached only by the Studio's own bundle. Lighthouse CI is on 0.16.1 since 2.1.0, which cleared the 18 that came through 0.15.1.

GitHub's dependency graph is on since 2026-12-12, so Dependabot reads `main`. That day it listed 46 open alerts, two critical (`proxy-addr`, `cross-spawn`), all against 2.0.0's lockfile: 2.1.0's versions and the overrides in `pnpm-workspace.yaml` clear all but the six above, so once 2.1.0 merges Dependabot should list those six and no more. More than six after the merge is a new advisory: start at step 1.

## Drills

Drilled on 2026-12-12, locally, against the September 2025 npm compromise (chalk 5.6.1, debug 4.4.2 and 17 more of the same maintainer's packages, each at its bad version). None was in the lockfile; it holds the clean releases that followed (chalk 5.6.2, debug 4.4.3, ansi-styles 6.2.3). The drill corrected two steps: the lockfile check now gives the exact command, and pins go in `pnpm-workspace.yaml`, not `package.json`.
