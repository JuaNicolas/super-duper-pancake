# Version 1.0.0 release candidate audit

Audit date: 2026-12-02.

**Protection update:** the branch and tag protections were configured after
this snapshot. See [repository protections](ci-cd.md#repository-protections)
for current settings and remaining gaps. The other blockers below remain open.

## Decision: V1.0 NOT READY

The local candidate passes the principal build, test and performance checks,
but it is not an immutable, CI-validated release revision. Production deployment
and release publication have not been exercised, `main` is not protected, and
security and accessibility release decisions remain open. Do not tag or deploy
version 1.0.0 until the blockers below are closed and the exact candidate has
passed main-branch CI.

The working tree contains staged, uncommitted changes on top of main commit
`42c1556`. The latest successful [main CI run](https://github.com/JuaNicolas/super-duper-pancake/actions/runs/46777564764)
validated that commit, **not** the staged candidate. Local validation used
Windows and Node 26; CI uses Linux and the repository's Node 24 configuration.

## Verification results

| Check | Result | Evidence and scope |
| --- | --- | --- |
| Production build | **Pass locally** | `npm run build:ci`; initial JS/CSS 346,519 bytes and total JS gzip 196,290 bytes; `check:bundle` passed. |
| Lint and types | **Pass locally** | ESLint, app/E2E/Storybook typechecks, cycle and dead-code checks passed. |
| Formatting | **Fail locally** | `format:check` flagged six existing GitHub YAML files. They are LF in Git and CRLF in this Windows checkout; checking those files with `--end-of-line auto` passes. The previous Linux main CI passed, but the normal local command is not portable as configured. |
| Unit tests and coverage | **Pass with caveats** | 256 passed and two expected failures. Coverage: statements 89.54%, branches 90.33%, functions 86.37%, lines 90.87%; all configured thresholds passed. Seven tooling tests passed. |
| Storybook | **Pass locally** | 65 interaction/accessibility story tests passed. |
| Playwright and automated accessibility | **Pass with skips locally** | The full production-build suite had 130 passes and two skips across Chromium, Firefox and WebKit. It includes axe and keyboard/focus tests. Forced-colors emulation is intentionally skipped in Firefox and WebKit. |
| Performance | **Pass locally** | Three production homepage Lighthouse runs had TBT 220, 164 and 174 ms (median 174 ms; limit 300 ms), median LCP 1,864 ms, median score 0.97 and CLS 0. The current candidate has not passed this gate in GitHub CI. |
| Dependency audit | **Pass locally** | `npm audit --audit-level=high` reported zero vulnerabilities. This does not resolve existing code-scanning alerts. |
| Security CI | **Not verified for candidate** | The last main run passed its audit, Gitleaks and CodeQL jobs; dependency review was skipped on the main push. That run does not cover the staged candidate. Two open CodeQL alerts exist on main, one with medium security severity. |
| Deployment and release | **Not verified** | No runs of the Netlify deploy or validated-release workflow were found, and GitHub lists no `production` environment or deployment records. Mocked deployment tooling tests passed; that is not a real deployment. |

The two `it.fails` tests in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts)
are the official round-one card-handoff expectation and a stale-write scenario
with independently constructed services that do not coordinate tabs. The
application's production path uses Web Locks, covered by browser recovery
tests; the service-only expected failure is not proof of a production lock
failure. `it.fails` can pass for an unrelated exception and must not be treated
as evidence that either scenario works.

The source, E2E, component-test, tooling and workflow searches found no `TODO`,
`FIXME`, `HACK` or `XXX` markers in the searched code/configuration files.
Absence of markers does not establish absence of technical debt.

## Blockers

| Priority / severity | Description | Impact | Proposed solution |
| --- | --- | --- | --- |
| P0 / Critical | The candidate is uncommitted and has no exact-SHA main-push CI evidence. | A tag or deployment would reference different code from the locally tested candidate. | Review and commit the intended changes through a PR, merge them, and require a successful full main-push run for the exact release SHA. Record the run ID and artifact. |
| P0 / Critical | No effective branch protection applies to `main`; the active `Master` ruleset has no included refs. | Direct pushes or history changes can bypass review and validation. | Configure and verify a matching ruleset requiring PR review, resolved conversations and **CI gate**, with force-push/deletion restrictions and limited bypass. Protect release tags too. |
| P0 / Critical | The `production` environment is absent and the deployment workflow has never run. | A reliable, approved production publication cannot be demonstrated. | Configure the intended Netlify site and protected GitHub environment, scoped token and site ID; rehearse the exact validated artifact on an isolated staging site, then validate the approved production deployment. Disable any bypassing auto-publish path. |
| P1 / High | Release workflow, artifact publication and rollback are untested end-to-end. CI artifacts expire after 30 days. | Release archives or recovery may fail when needed; a failed smoke test does not automatically undo a live deploy. | Publish a designated prerelease from an exact validated main commit; verify generated notes, ZIP/tar files, checksums and provenance. Rehearse rollback and define recovery after artifact expiry. |
| P1 / High | Two open CodeQL alerts on main include [a medium-severity alert](https://github.com/JuaNicolas/super-duper-pancake/security/code-scanning/1); native Dependabot alerts, secret scanning and push protection report disabled. | CI success does not mean findings were resolved or that ongoing alerts are enforced. The new candidate has not had GitHub security checks. | Triage both alerts, fix or document explicit risk acceptance, enable available native protections and an alert policy, and run all security jobs on the exact candidate. |
| P1 / High | Accessibility timing and manual assistive-technology validation are unresolved. | The fixed 60-second turn may exclude players; automated scans cannot establish conformance or screen-reader usability. | Have an accessibility/product owner assess WCAG timing and decide an equitable accommodation or documented exception. Test actual screen readers, browser zoom, forced colors, physical devices and audible/visual cues. |
| P1 / High | The official round-one handoff differs from the documented house rule; two tests remain expected failures. | Rule fidelity is unresolved and expected-failure tests can mask unrelated failures. | Obtain a product decision on official versus house rules, implement or explicitly label the chosen behavior, and replace expected failures with meaningful passing tests or formally accept the remaining service-only limitation. |
| P2 / Medium | Full formatting verification fails on the Windows checkout because workflow YAML is checked with CRLF against Prettier's default outside `web`. | Developers cannot reproduce the documented quality gate reliably. | Make the repository-wide line-ending/Prettier policy consistent, rerun the unmodified quality gate locally and in CI, and avoid changing unrelated content. |

See the [deployment readiness audit](release-readiness-audit.md),
[accessibility review](accessibility-review.md), [game rules review](game-rules-qa.md)
and [performance investigation](performance-report.md) for detailed evidence.

## Final release checklist

- [ ] Resolve the blockers above and record product/security/accessibility sign-off.
- [ ] Review, commit and merge the desired candidate; ensure the release SHA is
      on protected `main` and its full CI, including security and Lighthouse, passes.
- [ ] Confirm the exact main-run production artifact and retention; rerun all
      gates on that revision, including formatting and the complete browser suite.
- [ ] Validate an isolated staging deployment: deep links and reload, browser
      assets, cache/security headers, language and saved-game recovery.
- [ ] Rehearse and document rollback, deployment approval, monitoring and owner.
- [ ] Create a prerelease tag only after validation; verify release notes,
      published archives, provenance and downloaded checksums.
- [ ] Complete actual production approval and smoke checks; verify the deployed
      SHA, target domain, TLS, routing, cache behavior and representative game.
- [ ] After final approval, create the final tag on the same validated commit,
      inspect the final release and communicate known limitations.

Recommended prerelease tag: **`v1.0.0-rc.1`** after the candidate passes CI.
Recommended final tag: **`v1.0.0`** only after release approval. Neither tag was
created by this audit. The existing public release/tag is `v0`; the package
manifest currently says `0.0.0`, so decide and document the versioning policy.

## Draft release notes — 1.0.0

> **Draft only; subject to blocker resolution and final candidate verification.**
>
> - Play a shared-screen, three-round party game with team rotation, timed turns,
>   scoring and final results.
> - Create, edit, import and export custom decks; choose a copy or explicitly
>   confirm replacement when an imported deck ID collides.
> - Resume games in the same browser, including scores and active-turn recovery.
> - Switch between English and Spanish with a saved language preference.
> - Use improved keyboard focus, accessible countdown and mobile layouts.
>
> **Known limitations:** browser storage is not a backup or cross-device sync;
> clearing site data can remove progress. Play requires a secure context and
> Web Locks. Players enforce spoken clues and guesses themselves. Timing
> accommodations and the precise round-one rules remain subject to release
> decisions.

## Post-v1.0 backlog

After the release blockers are closed, prioritize:

1. Add automated browser-based post-deployment checks and a durable rollback
   path that does not depend on expiring CI artifacts.
2. Expand real-user performance and persisted-game profiling beyond the
   homepage Lighthouse lab check.
3. Add routine manual assistive-technology and real-device testing, including
   non-Chromium forced-color coverage and visual regression baselines.
4. Evaluate portable game backups, data synchronization and improved
   adjudication; browser storage and shared-screen secrecy remain limited.
5. Improve state immutability and extract infrastructure boundaries if a
   multiplayer or server-authoritative mode is introduced.
