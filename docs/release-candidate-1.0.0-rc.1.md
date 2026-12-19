# Release candidate 1.0.0-rc.1

Prepared on 2026-12-02. **Not approved for public release or deployment.**
Local validation is not a substitute for review and successful CI on the exact
release commit. See the [release and deployment audit](release-readiness-audit.md)
and [v1 audit](v1-release-candidate-audit.md) for the earlier findings.

## Release notes and changelog

- Play a two-team, three-round game with timed turns, scoring and final results.
- Set passed and missed cards aside until the next turn, and communicate the
  one-guess rule for the later rounds.
- Create, edit, import and export custom decks. ID collisions offer a copy,
  explicit replacement or cancellation instead of silently overwriting a deck.
- Recover saved game progress, scores and turn deadlines in the same browser;
  coordinate game ownership across tabs with Web Locks.
- Switch between English and Spanish with a persistent language preference.
- Improve mobile controls, keyboard access, focus, countdown and reduced-motion
  behavior; add browser and component accessibility coverage.
- Add Playwright and Storybook coverage, production bundle budgets, a Lighthouse
  gate, and release/deployment workflow and protection documentation.

## Candidate validation

These results cover the local release candidate tree on Windows with Node
26.13.1, not the Linux/Node 24 GitHub Actions environment.

| Check | Local result |
| --- | --- |
| Production build and bundle | Pass; initial JS/CSS 346,519 bytes and all JS gzip 196,290 bytes. |
| Formatting, lint and types | Pass, including application, E2E and Storybook typechecks. Cycle and dead-code checks pass. |
| Unit tests and coverage | 256 passed, two expected failures; statements 89.54%, branches 90.33%, functions 86.37%, lines 90.87%. |
| Tooling tests | Seven passed. |
| Storybook | 65 tests passed, including interaction and automated accessibility checks. |
| Playwright | 130 passed and two skipped across Chromium, Firefox and WebKit against the production build, including automated accessibility tests. |
| Lighthouse | Pass: median TBT 171 ms against 300 ms, median LCP 1,871 ms against 3,000 ms, median performance 0.97 against 0.8, median CLS 0 against 0.1. One TBT sample was 437 ms, above the per-run threshold; the configured assertion uses the median. |
| Dependency audit | `npm audit --audit-level=high` reported zero vulnerabilities. |
| Staged secret scan | Gitleaks 8.30.1 reported no leaks in the staged changes. |
| Security CI and deployment | Pending for the candidate. A local dependency audit and staged secret scan do not replace GitHub CodeQL, dependency review, or deployment validation. |

## Checklist

- [x] Prepare the dedicated `release/1.0.0-rc.1` branch and set the private
      npm package and lockfile root versions to `1.0.0-rc.1`.
- [x] Run the local checks above and document their limitations.
- [x] Run a local staged secret scan.
- [x] Review and commit intended changes on the release branch.
- [ ] Obtain an independent approval and merge through the protected branch.
- [ ] Verify all GitHub checks, including security and Lighthouse, on the exact
      merged SHA and record its successful main-push run and artifact.
- [ ] Triage open code-scanning alerts and obtain security and accessibility
      sign-off, including timing accommodations and manual assistive testing.
- [ ] Configure the protected production environment and separately rehearse
      staging deployment, routing, refresh, assets, caching and rollback.
- [ ] After exact-SHA main CI passes, create `v1.0.0-rc.1` and verify the
      release workflow, notes, archives, checksums and provenance.
- [ ] Approve the candidate and deployment, then verify the live site and
      release; create `v1.0.0` only after all release decisions are complete.

## Known limitations and risk

| Risk | Assessment and action |
| --- | --- |
| Release and deployment | **Critical:** the new workflows and production environment have not been exercised end to end. Review the [deployment audit](release-readiness-audit.md), configure a separate staging site and rehearse release, deployment and rollback. |
| Exact-candidate evidence | **Critical:** local tests do not establish that the candidate passes protected main CI or the Linux/Node 24 environment. Revalidate the exact merged SHA and artifact. |
| Security | **High:** two CodeQL alerts were open on main at the previous audit, including one medium-severity alert. Triage them and run candidate-specific GitHub security jobs; the local audit is not an alert-resolution gate. |
| Accessibility | **High:** fixed 60-second turns may exclude players; timing accommodation requires a product/accessibility decision. Screen readers, actual browser zoom, OS high contrast and physical devices still need manual testing. Forced-colors tests are skipped in Firefox and WebKit. |
| Gameplay rules | **High:** the round-one handoff is a documented house-rule variant rather than the referenced official behavior. The official-handoff test and an uncoordinated service-only stale-write test remain expected failures, which are not evidence of correct behavior. Decide and document the product rule; browser tabs use Web Locks. |
| Data and fairness | **Medium:** browser storage is not a backup or cross-device sync; clearing site data can remove decks and games. Play requires a secure context and Web Locks. Shared-screen secrecy, spoken guesses and device-clock integrity are not enforced against deliberate manipulation. |
| Performance | **Medium:** local median budgets pass, but one sample exceeded the TBT limit and production CI consistency remains unverified. |

## Version and promotion policy

The application is a private npm package; the app does not display its package
version. The release workflow requires the tagged commit to be reachable from
`main` and to have a successful main-push CI run for that exact SHA. Do not push
the RC tag before those conditions are met.

Tagging the same validated commit `v1.0.0` preserves the exact source and
production artifact, but its package metadata will still say `1.0.0-rc.1`.
If stable package metadata must say `1.0.0`, update it in a new commit and run
full validation again; that is a new candidate and artifact, not immutable
promotion of the RC. Release owners must choose explicitly.
