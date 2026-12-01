# Testing pyramid and coverage ownership

## Recommended pyramid

```text
                  / E2E: feature journeys \
                 / 4 viewport checks    \
                /----------------------\
               / Components: 64 stories \
              / real DOM, interactions,   \
             / keyboard, focus and WCAG    \
            /------------------------------\
           / Unit/controller: 224 passing tests \
          / rules, boundaries, timers, storage\
         / and deterministic state transitions \
```

The original refactor was verified with 11 journeys across three browsers.
Four responsive viewport checks and additional recovery scenarios now run on all
three browsers as well. Counts are not quotas. A story
without a play function still renders and receives an accessibility audit.
Three E2E browser projects multiply executions, not distinct user journeys.
Prefer the lowest layer that can reliably detect the regression; do not
reproduce the same acceptance script in all three runners.

The Angular CLI suite is not exclusively pure units: it also contains TestBed
service/controller integration tests. Keep those fast, deterministic tests where
they protect lifecycle, state or browser-API error paths. Moving every TestBed
fixture into Storybook would increase browser cost without improving confidence.

## Review findings and implemented changes

Before this review there were 219 Angular tests, 56 stories in 14 groups, and
23 E2E scenarios executed in three browsers (69 executions). Domain coverage was
already strong; the top of the pyramid unnecessarily repeated UI variants.

| Existing E2E coverage                                                    | Decision and new owner                                                                                                            |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Required player names, player-count enablement, invalid team composition | Storybook player-form Error/Filled stories; unit tests retain validation boundaries and state preservation                        |
| Separate successful team setup and home-to-setup tests                   | Covered once by the full application journey, which already performs real setup and routing                                       |
| Detailed 3/2/1/GO timing and exact turn deadline                         | Fake-clock countdown/gameplay units; component stories verify hidden cards, confirmation and actual browser focus                 |
| Correct action and round-one Pass restriction                            | Gameplay component interaction; GameService units verify exact scoring and queue mutations                                        |
| Round-two and round-three passing variants                               | Gameplay component stories for both rounds; service units retain pass ordering and no-score invariants                            |
| Two separately seeded round-completion tests                             | Unit transition matrix owns deck restoration and cumulative scores; the full E2E journey still traverses both real summary routes |
| Both winner branches and tie through dozens of extra guesses             | Unit winner/score matrix plus Default, SecondTeamWins and Tie component stories                                                   |
| Built-in deck listing/protection and pasted JSON validation              | Deck component stories; service units cover protection, serialization and invalid inputs                                          |
| Standalone timer-expiry E2E                                              | Merged into active-turn reload/resilience coverage, including the global alert and dismissal                                      |

Fifteen old E2E cases were removed or consolidated; three missing browser
journeys were added. At that point there were **11 scenarios / 33 browser executions**:
**52% fewer scheduled E2E executions**, while retaining Chromium, Firefox and
WebKit for every remaining journey. This is not a benchmarked runtime guarantee.

One selector-heavy team-roster TestBed test was moved into the existing Filled
story, including whitespace trimming, button enablement, switching and removing
players. Final-results unit tests now assert computed winner/totals and reset
contracts rather than duplicating scoreboard markup assertions. Existing domain
boundary matrices were retained. No production behavior was changed.

### Previously missing coverage now added

| Risk                                                                                                                                       | Coverage added                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deck-selection page was rendered by localization tests but its minimum-card controls and selection errors were not independently exercised | New Deck selection stories: playable default, 49-card disabled state, surfaced service failure and mobile                                         |
| Creating a custom deck did not prove that the configured game actually used it                                                             | Custom-deck lifecycle E2E now selects the edited deck, validates the selected card membership and resumes play after deleting the original source |
| Refreshing during the preparation countdown could accidentally start a turn                                                                | E2E reloads during preparation, verifies handoff and hidden cards, then advances the browser clock beyond the abandoned countdown                 |
| Deadline elapsed while the app was closed                                                                                                  | E2E loads a valid but expired active turn, verifies the alert and unchanged unsolved cards, then reloads to prove it is archived only once        |
| Home-screen replacement cancellation could discard saved progress                                                                          | E2E dismisses the real native confirmation, reloads and verifies preservation, then accepts replacement and verifies clean setup                  |
| Only the gameplay phase guard had direct guard-contract tests                                                                              | Unit guard matrix now checks all four protected routes for missing, incompatible and compatible state                                             |
| CI did not run the pyramid's largest layer or compile the production app                                                                   | Dedicated unit/production-build workflow added alongside component and browser workflows                                                          |

## What belongs at each layer

| Concern         | Unit / controller                                                                                                              | Storybook / component                                                                              | Playwright E2E                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Teams and setup | Name/roster boundaries, balancing, rotation, stale-team invalidation, preservation on rejected commands                        | Actual form bindings, disabled actions, validation alerts, switching/removing players              | Configure named teams as part of one complete game                                                                       |
| Decks           | Validation, uniqueness, size/capacity limits, immutable snapshots, serialization and failure branches                          | Built-in protection, editor/JSON controls, invalid-import recovery, playable/minimum-card states   | Persist real CRUD, select a custom deck, preserve a running game's snapshot; actual file input and downloaded bytes      |
| Gameplay        | Exactly-once scoring, pass policy and queue order, round transitions, same-deck invariant, shuffle properties                  | Card hidden/revealed states, correct/pass buttons, round-specific controls, confirmation and focus | Real setup-to-finish routing and service/template wiring                                                                 |
| Time            | Exact deadlines, rounded seconds, replacement/reentrancy, late callbacks, destruction and countdown boundaries using fake time | Timer presentation, start/stop/expiry feedback, countdown dialog and focus trap                    | Original deadline across reload, expiration while closed, abandoning preparation on reload                               |
| Results         | Winner/tie calculation, per-round/cumulative totals, clean new-game state                                                      | Both winner variants, tie, semantic scoreboard and round details                                   | Full final-results transition, persistence and Play again                                                                |
| Persistence     | Invalid/legacy shapes, duplicate history, quota/blocked access, safe in-memory operation                                       | Isolated in-memory providers, never the developer's localStorage                                   | Actual browser storage and reload, one representative corrupt record, resume navigation, native replacement confirmation |
| Localization    | Catalog parity, interpolation, invalid preference and fallback, live state preservation                                        | Language selector mouse/keyboard, translated labels, document language and focus                   | Settings navigation, translated route title and selection persisting after reload                                        |
| Accessibility   | Isolated policy/error branches when appropriate                                                                                | WCAG audits for every story, contrast, roles/names, keyboard navigation and focus                  | Representative real-page/overlay scans, keyboard/focus and dialog isolation; avoid every route/state combination         |

Some overlap is deliberate: scoring is calculated exhaustively in units, rendered
in a few component states, then wired through one E2E game. Browser download tests
must remain even though unit tests mock Blob URLs; mocks cannot prove a download
event or exported file bytes. Likewise, in-memory Storybook storage cannot prove
browser persistence or native confirmation behavior.

Exact countdown boundary checks belong to fake-clock units. A real-time countdown
component smoke test remains to catch Angular/browser integration issues, but
there is no second E2E assertion of each numerical step.

## Remaining gaps and limits

These are explicit follow-ups, not claims that automated coverage is complete:

1. **Real touch/device smoke (highest follow-up):** swipe edge cases use synthetic
   unit gestures; mobile stories and snapshots check layout, not physical touch
   scrolling or gesture delivery. Add one real touch-enabled gameplay smoke
   when supporting a specific device/browser regression, rather than duplicating
   the full desktop suite in every mobile viewport.
2. **Approved visual baselines:** the 17-story desktop/mobile capture list exists,
   but no reviewed CI-platform images are committed. Review and commit baselines
   before enabling blocking comparisons. Visuals are a component-level companion,
   not a fourth copy of the E2E journey.
3. **Manual accessibility and audio:** automated audits do not prove screen-reader
   announcements, browser/OS audio permissions, real alarm audibility, zoom or
   forced-colors usability. Audio API failures have unit coverage; periodically
   exercise these behaviors on target devices and assistive technologies.
4. **Broader localized/overlay accessibility:** representative Spanish and open
   language-menu states now receive browser audits, but not every locale and
   overlay is covered. See the [accessibility review](accessibility-review.md)
   for the Firefox/Windows limitation. Add states for concrete new risks, not a
   blind locale-by-browser-by-story Cartesian product.
5. **Environment-specific persistence:** quota and denied-storage failures are
   covered deterministically with mocks, not every private-browsing/storage
   policy. The single-writer Web Lock and persistent-profile browser restart are
   tested in all three browser projects; browser eviction and device loss remain
   outside local storage's guarantees.

No new line/branch coverage percentages were measured for this refactor. Historical
coverage in [the earlier review](testing-review.md) is not evidence that every
route, device or accessibility criterion is covered today.

## Running and maintaining the pyramid

From `web`:

```sh
npm test -- --watch=false
npm run storybook:typecheck
npm run storybook:test
npm run e2e:typecheck
npm run e2e
npm run build
npm run storybook:build
```

For local iterations, select the affected unit specs or story files first.
Run all stories when shared decorators/providers change. Run the cross-browser
suite when changing routing, storage, downloads or browser lifecycle behavior.
No new packages or competing test runners are needed.

[CI](../.github/workflows/ci.yml) runs quality, unit coverage and production build
in parallel, then components and production-artifact E2E on full runs.
The 11 browser-contract journeys and four mobile-layout checks run in Chromium,
Firefox and WebKit with HTML
reports and retained failure traces. See the [CI/CD guide](ci-cd.md) for the event
matrix, diagnostics, enforced coverage floors and deployment/release boundaries.

Require **CI gate** in repository settings. Retries are diagnostics, not
permission to accept flaky tests; verify refactors with zero E2E retries.
Do not use test-count quotas or coverage floors as a substitute for missing
behavioral assertions.

Before adding an E2E test, name the browser boundary that cannot be tested below
it. Keep real file input/download, reload, routing and native-dialog contracts at
the top. Move UI variants down without replacing service commands with test-only
behavior or weakening persistence validation. Reuse shared data factories and
role/name selectors; never use arbitrary sleeps.

See the [component guide](component-testing.md) and
[E2E guide](../web/e2e/README.md) for implementation conventions.
