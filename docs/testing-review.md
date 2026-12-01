# Test-suite review and improvement

This report records historical service/UI coverage measurements. For the current
unit/component/E2E ownership review, suite refactor and remaining gaps, see the
[testing pyramid](testing-pyramid.md).

## Summary

The existing suite already protected most core game rules. The initial review added
**38 focused scenarios**, bringing the suite from **119 to 157 passing tests**
across the same **12 spec files**. A UI-focused follow-up adds **28 more scenarios**,
bringing that review's suite to **185 passing tests across 14 spec files**.
No production game logic was changed during those test-only improvements.
The subsequent localization feature adds **30 tests**, bringing the suite to
**215 passing tests across 17 files**.

The work adds shared data factories and game scenario builders, deterministic
shuffle setup, clearer corruption-case names, lifecycle/persistence edge cases,
and a reproducible coverage command.

## 1. Coverage assessment at the test-review cutoff

Measured with the Angular CLI's existing Vitest runner and the matching
`@vitest/coverage-v8` development dependency.

| Metric        | Baseline | Initial service improvements | UI follow-up before i18n |
| ------------- | -------: | ---------------------------: | -----------------------: |
| Statements    |   86.97% |                       87.57% |                   96.26% |
| Branches      |   88.38% |                       89.60% |                   93.40% |
| Functions     |   84.12% |                       84.12% |                   87.83% |
| Lines         |   88.94% |                       89.49% |                   97.30% |
| Passing tests |      119 |                          157 |                      185 |

### Priority source files: initial service improvements

| Source                  | Baseline lines / branches | Improved lines / branches |
| ----------------------- | ------------------------: | ------------------------: |
| GameService             |           98.38% / 91.48% |             100% / 96.80% |
| DeckService             |           97.50% / 97.36% |               100% / 100% |
| TimerService            |               100% / 100% |               100% / 100% |
| StorageService          |               100% / 100% |               100% / 100% |
| shuffleCards            |               100% / 100% |               100% / 100% |
| Saved-state validation  |           93.22% / 86.80% |           94.91% / 87.50% |
| RoundSummary controller |             100% / 83.33% |             100% / 83.33% |

These percentages cover **sources represented by the test build/runtime**, not
every application route. The initial report omitted home, deck selection, deck
management, final results, and rules; team setup's template initially had **0%
coverage** because its tests instantiated only the controller. The follow-up
included deck management, final results, and full team-setup fixtures. Home,
deck selection, and rules were absent at that cutoff. The subsequent localization
tests now render those pages too. Do not interpret any aggregate percentage as
proof that every page interaction is tested.

Angular-generated template and signal code also affects reported counters.
The comparable baseline and initial service-improvement denominators remained
733 lines, 1,006 statements, 577 branches, and 189 functions. The expanded UI
scope at that cutoff contained **854 lines, 1,205 statements, 637 branches, and 222 functions**,
with 831 lines and 595 branches covered. Thus the UI follow-up improved coverage
while also measuring more application code, rather than excluding difficult
sources. Test-only builders remain excluded from the JSON report.

### UI coverage at the test-review cutoff

| Source                    |  Lines | Branches |
| ------------------------- | -----: | -------: |
| TeamSetup controller      |   100% |   94.87% |
| TeamSetup template        |   100% |     100% |
| DeckManagement controller |   100% |   95.83% |
| DeckManagement template   | 97.95% |      90% |
| FinalResults controller   |   100% |     100% |
| FinalResults template     |   100% |     100% |

### What was already protected

- Fisher-Yates swap ranges, non-mutation, and empty/single-card utility inputs.
- Turn shuffling with 50, 40, 9, 3, and 2 remaining cards in all three rounds.
- Excluding guessed cards, changing an unchanged shuffle, and preventing
  last-card information leakage, with the single-card exception.
- Passing rules, unsolved-card retention, ordinary team/clue-giver rotation,
  and points derived from completed and active turns.
- Fixed deck identities through all rounds, source-deck edits, and reloads.
- Automatic timeouts, expired actions before interval ticks, restored deadlines,
  and expired saved turns.
- Round transitions, final completion, round-specific guessed-card lists,
  countdown timing/cancellation, and pre-turn card hiding.
- Malformed imports, custom-deck limits, collection-size limits, built-in
  protection, JSON round trips, corrupt saved games, and legacy saved records.
- Storage size boundaries, malformed JSON reads, and blocked/quota exceptions.

High coverage did not prove every meaningful behavior: TimerService and
StorageService already reported 100%, yet callback reentrancy, Angular teardown,
and application-level persistence failure still lacked explicit assertions.

## 2. Missing scenarios identified and added

| Priority | Given                                               | When                                                                         | Then                                                                                    |
| -------- | --------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| High     | Teams configured, no playable deck                  | An empty deck is selected                                                    | Reject it without changing setup, storage, or timer state                               |
| High     | No game, or a handoff without an active turn        | A gameplay command is invoked                                                | Reject it without creating progress, revealing cards, or awarding points                |
| High     | A game already in progress                          | Teams or the original deck are replaced                                      | Reject the command and preserve the persisted game                                      |
| High     | Points in completed turns and a new active turn     | The active turn ends and the game reloads                                    | Count every point once, preserving per-team/per-round totals                            |
| High     | Teams with three and two clue givers                | Seven turns alternate                                                        | Wrap each roster independently and retain correct turn metadata                         |
| High     | One remaining card in each round                    | Correct is pressed at the exact deadline before a timer tick                 | Preserve the card and score; only the next legal turn can complete the round            |
| High     | An old turn's expiration callback is queued         | A newer turn is active when that callback arrives                            | Do not end, overwrite, or alter the newer turn                                          |
| High     | A scored active game                                | A new game starts and the old deadline passes                                | Clear scores/history and suppress the old timeout                                       |
| High     | Browser writes throw quota errors                   | Games and custom decks are used                                              | Preserve in-memory scoring, rotation, timeout handling, and draft usability             |
| High     | Corrupt saved history                               | Duplicate IDs, overlapping turns, or an inconsistent team index are restored | Discard invalid progress and allow a clean game                                         |
| High     | Raw saved JSON is malformed                         | A new game is created                                                        | Replace malformed storage with valid progress                                           |
| Medium   | A valid stored deck exists                          | An empty or falsely built-in deck is saved                                   | Reject it without overwriting the collection                                            |
| Medium   | A deck was supplied by an editor                    | The caller later changes its names, IDs, or card array                       | Keep live and restored snapshots independent                                            |
| Medium   | A stored deck collection is malformed               | It is restored                                                               | Reject wrong shapes, duplicate IDs, empty decks, built-in flags, and excess deck counts |
| Medium   | A built-in deck is exported                         | A mocked UUID is assigned to its custom copy                                 | Preserve card data and leave the built-in original unchanged                            |
| Medium   | A timer expires                                     | Its callback starts a new timer                                              | Keep the new timer running and expire it exactly once                                   |
| Medium   | A timer is already running                          | An invalid deadline is supplied                                              | Throw without cancelling the original timer                                             |
| Medium   | A deadline is exactly now                           | The timer starts                                                             | Expire immediately and leave no pending interval                                        |
| Medium   | Angular owns a timer instance                       | TestBed destroys the injector                                                | Cancel the pending callback and interval                                                |
| Medium   | The browser has no localStorage API                 | Storage operations run                                                       | Permit the documented in-memory fallback                                                |
| Medium   | Round one is complete and round two includes a pass | Round two completes                                                          | Show only current-round turns/passes/guesses while retaining cumulative points          |

Empty/single-card shuffle tests and ordinary round-completion tests were retained,
not duplicated just to increase the count.

### Language selection

Language selection was not implemented at the initial review cutoff. It is now
implemented separately with English/Spanish catalogs and a library-independent
TranslationService. See [internationalization](../README.md#internationalization).

The localization feature adds **30 scenarios** across
[service tests](../web/src/app/core/i18n/translation.service.spec.ts),
[live UI tests](../web/src/app/core/i18n/translation-ui.spec.ts), and
[settings/router tests](../web/src/app/pages/settings/settings.spec.ts).
They cover browser-region normalization and English fallback, stored selection
precedence, reload persistence, invalid preferences, blocked storage, catalog
key/parameter parity, live page/title/accessibility updates, already-visible
errors, winner text, and a language switch during the countdown without starting
or resetting the timer. Settings are exercised through the Material select
harness and actual lazy routing. Game records and card identities remain
unchanged by language switching.

## 3. New tests and reusable setup

### Initial service-focused changes

- [GameService](../web/src/app/core/services/game.service.spec.ts):
  **21 new scenarios**, plus descriptive names for the existing corruption matrix.
- [DeckService](../web/src/app/core/services/deck.service.spec.ts):
  **9 new scenarios**; existing built-in export coverage now mocks its UUID and
  checks original/card preservation.
- [TimerService](../web/src/app/core/services/timer.service.spec.ts):
  **6 additional scenarios**, including expanded deadline matrices.
- [StorageService](../web/src/app/core/services/storage.service.spec.ts):
  **1 new scenario** for an unavailable browser API.
- [RoundSummary](../web/src/app/pages/round-summary/round-summary.spec.ts):
  **1 new scenario** for round-local statistics versus cumulative scores.
- [Gameplay](../web/src/app/pages/gameplay/gameplay.spec.ts):
  existing integration tests now reuse builders and deterministic shuffle setup.

### UI-focused follow-up

- [DeckManagement](../web/src/app/pages/deck-management/deck-management.spec.ts):
  **14 new scenarios** cover form bindings and whitespace normalization, invalid
  drafts, built-in copy versus custom editing, confirmed/cancelled deletion
  without changing an active game, JSON error recovery, file cancellation/read
  failure, the exact 1 MB size boundary, download URL cleanup, download failures,
  and phase-dependent return navigation.
- [FinalResults](../web/src/app/pages/final-results/final-results.spec.ts):
  **5 new scenarios** exercise both winners, ties, all three rounds of rendered
  scores, absent saved results, derived point totals, and Play again resetting
  state and navigating to setup.
- [TeamSetup](../web/src/app/pages/team-setup/team-setup.spec.ts):
  **9 new scenarios** cover actual form events, button enablement, rendered
  rosters and names, switching/removing players, overlong names, missing teams,
  default names, saved-game confirmation/cancellation, reuse of setup state,
  and surfaced service validation errors. Its four existing controller tests
  now share a real Angular fixture and call-through service spies.

These page tests use real services and templates. Only browser boundaries such
as confirmation, file reads, download APIs, and navigation are mocked. Form
tests wait for Angular to settle between input and submit events, matching
separate user interactions rather than collapsing them into one render cycle.
File reads are resolved/rejected deterministically; exact timer assertions use
fake clocks, without real sleeps.

### Factories and scenario builders

[game-fixtures.ts](../web/src/app/testing/game-fixtures.ts) provides:

- `createDeck(count, options)`: fresh card records with deterministic IDs, names,
  and configurable deck identity/name prefix.
- `createTeams([teamAPlayers, teamBPlayers])`: fresh team/player records, including
  deliberately uneven rosters.
- `prepareGame(game, deck, teams)`: initializes a real GameService using commands.
- `completeRound(game)`: completes the currently remaining cards using a bounded
  loop, rather than assuming every scenario still has 50 unsolved cards.
- `TEST_NOW`: a fixed UTC clock baseline for valid persisted-game timestamps.

Builders do not configure TestBed, directly mutate game records, hide assertions, or silently
ignore errors. Specs retain ownership of providers, fake clocks, storage, and
mock cleanup. Corruption tests alter cloned saved records, not the service's
live signal value.

### Given / When / Then layout

Tests use concrete factories/setup for **Given**, a separated command or clock
advance for **When**, and observable outcomes for **Then**. Blank lines separate
the phases; test names describe the condition/action/result rather than relying
on repetitive comments.

For example, the timer replacement scenario establishes a valid running timer,
attempts an invalid replacement, then asserts that only the original callback
expires. The last-card scenarios explicitly set the clock without running
intervals, so they exercise the action/deadline race rather than an already-ended
turn.

### Deterministic randomness and Angular practices

- Real-game specs fix `Math.random()` by default; existing shuffle tests retain
  their explicit Fisher-Yates draw sequences and unchanged-order cases.
- Team/card fixture IDs are deterministic. Built-in export uses a mocked UUID
  only where the exact generated ID is part of the assertion.
- Real GameService/TimerService/StorageService behavior is exercised together;
  only clocks, random draws, and browser failure conditions are controlled.
- Timer tests use TestBed injection so Angular-owned destruction is verified.
- Angular CLI initializes the test environment. Components use TestBed fixtures
  and explicit change detection; no separate competing Vitest setup was added.
- Cleanup destroys Angular instances, restores mocks/globals, clears storage, and
  restores real timers. No real sleeps or probabilistic distribution assertions
  were introduced.

## 4. Recommended future testing strategy

1. **Protect behavior before chasing percentages.** Keep tests for score
   conservation, card membership/identity, legal phases, rotation, timeout races,
   and invalid recovery. Retain module-level coverage visibility, but do not add
   tests that merely repeat constants or language/framework behavior.
2. **Expand the reported behavior scope honestly.** Localization tests now render
   home, deck selection, and rules, but do not exhaustively test their actions.
   Deck management, final results, and team setup templates are covered. Verify which
   files appear in reports before considering an overall coverage gate; an
   expanded denominator may reduce the percentage without reducing quality.
3. **Exercise remaining browser-facing boundaries next.** Prioritize deck
   selection's playable-card threshold and failure feedback, home resume/reset
   actions, and real guarded navigation. Editor save/import/export, setup form
   bindings, and final-results winner/tie rendering now have focused tests;
   avoid repeating the entire service matrix in UI tests.
4. **Add a small approved E2E suite.** Cover setup -> handoff -> countdown ->
   gameplay, refresh during active play, both transitions, final scores, and
   keyboard/mobile interaction. Unit tests should remain responsible for exact
   deadlines and exhaustive shuffle/remaining-card cases.
5. **Run tests/build/coverage in CI.** Use `npm ci` and the committed lockfile.
   Keep runner and coverage-provider versions compatible. Set any future coverage
   gates by critical module and justified baseline rather than imposing 100%
   globally on generated Angular code.
6. **Strengthen persisted-state contracts as they evolve.** Add named invalid
   history/schema cases for newly introduced fields or game modes. Separate pure
   validator tests only when that improves navigation, while retaining real
   service restore tests. Define clock-skew and migration behavior before testing
   assumptions about them.
7. **Test observable persistence status when implemented.** Current tests preserve
   the existing best-effort/in-memory contract; they do not promise durability
   after quota/blocked writes. A future unsaved-progress notice needs explicit
   result/status tests.
8. **Keep localization contracts protected.** Maintain catalog parity, persisted
   locale recovery, live feedback/title updates, and uninterrupted countdowns.
   Add bilingual keyboard/mobile browser flows when introducing the E2E suite.

## Running and verification

From `web`:

```sh
npm test -- --watch=false
npm run test:coverage
npm run build
```

`test:coverage` creates HTML and JSON-summary reports under
`web/coverage/party-cards`, excludes `src/app/testing`, and prints a summary.
Coverage output is already ignored by Git.

Verified results:

- Initial focused services/fixture-consumer suite: **142 tests passed across 7 files**.
- Initial full coverage suite: **157 tests passed across 12 files**.
- UI-follow-up page specs: **32 passing tests across 3 files**.
- UI-follow-up full coverage suite: **185 tests passed across 14 files**.
- Localization full suite: **215 tests passed across 17 files**.
- Production build passed during the initial review. The follow-up changes only
  specs and this report, not production code.
- Scoped source/report formatting and Git whitespace checks passed.

The report records this review's baseline and results, not a claim that all
possible inputs or future features have automated coverage.
