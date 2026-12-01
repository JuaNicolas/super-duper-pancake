# End-to-end tests

## Install and run

Use the same supported Node.js version as the application. From `web`:

```sh
npm ci
npm run e2e:install
npm run e2e:typecheck
npm run e2e
```

Playwright starts and stops the Angular development server at
`http://127.0.0.1:4300`. Locally it can reuse an existing server at that address;
stop any unrelated server there before running. CI always starts a fresh server.
No backend, account, environment file, or manually started server is required.
Browser binaries must be installed again after Playwright upgrades. On Linux,
`--with-deps` also installs required OS libraries; this may require elevated privileges.

```sh
npm run e2e -- --project=chromium
npm run e2e -- e2e/tests/decks.spec.ts
npm run e2e -- --grep "refresh|preparation|expired"
npm run e2e -- --workers=2
npm run e2e:headed -- --project=firefox
npm run e2e:ui
npm run e2e:report
```

The default run covers Chromium, Firefox, and WebKit. Lower the worker count on
resource-constrained machines. `e2e:ci` forbids focused tests; when `CI` is set,
configuration also enables two retries and limits each job to two workers.

## Architecture

- [playwright.config.ts](../playwright.config.ts): browser projects, server
  lifecycle, parallel execution, retries, HTML reporting, failure screenshots
  and retained failure traces.
- [fixtures/test.ts](fixtures/test.ts): fresh browser context per test, optional
  persisted game/decks, deterministic English locale and reusable page objects.
  Import `test` and `expect` from this fixture, not directly from Playwright.
- [pages/](pages/): reusable user actions and accessibility-first locators.
  Assertions about feature outcomes stay in the specs; readiness assertions
  belong beside the actions that require them.
- [data/factories.ts](data/factories.ts): setup data and legal saved-game history.
  Reuses the existing pure deck/team builders and application model types.
  It does not import Angular services into the browser or bypass commands during play.
- [utils/storage.ts](utils/storage.ts): persisted-state inspection.
- [tests/](tests/): independent feature specs; no execution order or shared state.

Saved-game fixtures are supplied via the browser context's initial storage state,
not an init script that overwrites progress on reload. History includes all 50
cards in each previous round, alternating teams, valid player rotation and
timestamps. Keep these fixtures aligned with the versioned persistence contract.
Do not weaken application validation to make a fixture load.

The game fixture installs Playwright's clock before navigation. It runs normally
so Angular can render; the game page object uses `clock.runFor` to execute the
nested countdown callbacks without waiting in wall time.
[utils/clock.ts](utils/clock.ts) fixes
`Date.now` at exact deadline boundaries while allowing timer polling and
rendering to continue, including across reloads. These advances represent
application time, not arbitrary sleep-based synchronization. Use web-first
assertions and locator auto-waiting; do not add `waitForTimeout`.

The current UI confirms readiness with **Start Turn** on the handoff screen.
This opens the countdown dialog and automatically reveals the first card after
GO; there is no separate confirmation or reveal button. Tests protect this
existing experience rather than adding test-only UI.

## Coverage

The suite includes feature journeys and four viewport checks, each executed on
Chromium, Firefox and WebKit. See the
[testing pyramid](../../docs/testing-pyramid.md) for the
audit, the removed duplication and the lower-level owners of UI/rule variants.

| Spec                 | Browser contract                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                 | Application shell, title and real lazy-route navigation to rules                                                                                                                                        |
| Completion           | Named team setup, all 150 guesses, reload at each summary and round transition, final scoreboard and Play again                                                                                         |
| Decks                | Custom create/edit/reload/select/delete lifecycle without losing the game's independent deck snapshot; real file upload and downloaded JSON bytes                                                       |
| Internationalization | Settings navigation, English-to-Spanish selection, translated title and preference persistence after reload                                                                                             |
| Resilience           | Turn and deadline recovery, tab handoff, clock rollback, storage errors, replacement confirmation and preservation of invalid saves                                                                    |
| Browser restart      | Persistent browser-profile restart retains an active turn, scores, custom deck and Spanish preference                                                                                                  |
| Mobile layout        | Countdown, card, timer, touch-target and keyboard disclosure behavior at small/large phone, phone landscape and tablet viewport sizes |
| Accessibility        | Representative axe scans, keyboard/focus behavior, dialog isolation, live-region semantics and enlarged-text portrait/landscape checks |

See the [accessibility review](../../docs/accessibility-review.md) for the
manual checks still required and the Firefox/Windows selector-scan limitation.

Name validation, minimum team sizes, built-in protection, pasted-JSON errors,
winner/tie variants, per-round pass controls and exact countdown timing are
covered by unit/component tests instead of separate E2E scripts. Browser
storage, downloads and native confirmations remain E2E responsibilities.

Focused scenarios seed legal state to reach recovery conditions efficiently. The full
game test performs setup and all 150 correct guesses through the UI without
seeding. Randomized card order is intentional: tests assert deck membership and
state invariants rather than assuming a shuffle result.

## Reports and failures

Every run writes an HTML report to `web/playwright-report`. Failure screenshots,
downloaded test output and traces live under `web/test-results`. Both are ignored
by Git. Open the HTML report with `npm run e2e:report`; inspect a failing test's
trace there, or use:

```sh
npx playwright show-trace "test-results/<failed-test>/trace.zip"
```

Traces are retained for failed attempts, including failed attempts later retried
successfully. Test output paths are unique per test/project/attempt. Do not commit
reports or upload traces to public services: they can contain entered game data.

## CI integration

The [CI workflow](../../.github/workflows/ci.yml) runs a Linux matrix with one job
per browser, uses the lockfile with `npm ci`, installs the matching browser and OS
dependencies, and uploads separate reports/failure diagnostics for 14 days.
Test types are checked in the quality job. CI downloads the production build
artifact and sets `E2E_USE_BUILD=true`; Playwright serves it with `serve:dist`
instead of rebuilding or using the development server. To reproduce, run
`npm run build:ci`, set `E2E_USE_BUILD=true` in your shell, then `npm run e2e:ci`.
Production mode never reuses an existing server.

Recommended repository settings:

- Require aggregate **CI gate** before merging; it includes all three browsers
  on PR/main/full runs. See the [CI/CD guide](../../docs/ci-cd.md).
- Treat flaky/retried tests as issues to investigate, not reasons to increase
  retries or insert sleeps. Start with the uploaded trace and HTML report.
- Cache npm dependencies, not browser binaries or `node_modules`. The workflow
  installs browser versions matching the locked Playwright package.
- If runtime grows, add Playwright sharding with blob report merging rather than
  introducing dependencies between tests.
- Keep unit tests and the production build as separate jobs. Local development
  server tests do not replace production-artifact validation.
