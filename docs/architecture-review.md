# Angular architecture review

## Executive summary

The application is a small, well-structured standalone Angular application, not
a candidate for a wholesale framework or state-management rewrite. Its strongest
boundaries are the game commands, domain models, validated persistence, and
lazy-loaded pages. The main weaknesses are duplicated policy, presentation
responsibilities mixed into gameplay, hidden persistence failures, and mutable
objects exposed through a read-only signal.

This review implements the low-risk, high-value improvements below. It does not
change the saved-game schema, game rules, deck identity, turn rotation, or timer
semantics. Higher-risk infrastructure and UX decisions remain explicit follow-up
work.

Baseline: commit `a5e42d6687d24c5d5079e80e2c476917f2e73d12`. The baseline
contained eight lazy-loaded pages, ten components including the shell and
scoreboard, 21 production application TypeScript files, and 11 spec files.
Line references described as baseline refer to that revision; linked source
files show the refactored implementation.

## Scope and method

Reviewed the application shell and configuration, all page controllers and
templates, shared scoreboard, models, services, pure validation/shuffle code,
global and feature styles, colocated tests, dependency manifest, compiler
configuration, routing, and repository tooling.

Checks included:

- TypeScript AST analysis of relative imports, including lazy `import()` calls.
- Production-module reachability from the bootstrap entry point.
- TypeScript checks with `noUnusedLocals` and `noUnusedParameters`.
- Exact selector searches before removing obsolete CSS.
- Focused tests followed by the full suite because compiler strictness applies
  throughout the application.
- Production compilation and browser checks of the changed presentation flows.

This is an architecture review, not an exploit-focused security audit. Import
analysis covers application modules, not internal dependencies of third-party
packages.

## Findings by area

| Area                          | Assessment and evidence                                                                                                                                                                                                                                                                                                                                                | Outcome                                                                                                                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Folder structure              | Route-local folders already colocate controllers, templates, styles, and tests. `core/services` mixes injectable infrastructure with pure validation. As features grow, a game/decks feature grouping would be clearer than expanding type-based folders.                                                                                                              | Retained existing paths to avoid churn; added a gameplay-local countdown component and small pure policy/navigation files. Defer a broader feature move until there is an actual second game mode or online deck feature. |
| Components                    | [Gameplay](../web/src/app/pages/gameplay/gameplay.ts) originally owned navigation, sound activation, countdown scheduling/focus, and gesture recognition. [DeckManagement](../web/src/app/pages/deck-management/deck-management.ts) owns editing, file reading, downloads, confirmation, and notifications. Responsibility count matters more than file length.        | Extracted countdown behavior. Keep swipes local until reused; defer a browser file-transfer boundary for deck management.                                                                                                 |
| Services                      | [GameService](../web/src/app/core/services/game.service.ts) was 286 lines at baseline, but its commands form a cohesive game orchestrator. Splitting it into unrelated CRUD services or adding a pass-through facade would obscure atomic transitions. It does couple orchestration to storage, timers, browser IDs/time, and audio.                                   | Keep its command/query boundary. Introduce infrastructure ports and a pure transition engine only when remote authority is required.                                                                                      |
| Routing                       | Pages imported `gamePath` from [app.routes.ts](../web/src/app/app.routes.ts), while that file lazily imported those pages. There were two import cycles when lazy edges were included: routes -> home -> routes and routes -> gameplay -> routes. There were no static-import cycles.                                                                                  | Moved phase-to-path mapping into [game-path.ts](../web/src/app/core/game-path.ts). Both lazy-edge cycles are eliminated; guards and resume behavior are unchanged.                                                        |
| State management              | One signal owns game state; scores derive from correct-card IDs, including the active turn. Original deck snapshots and absolute deadlines are sound. However, `asReadonly()` prevents setting the signal, not mutation of nested teams/cards/turns.                                                                                                                   | Preserved the current architecture. Plan compile-time read-only domain collections and boundary cloning before introducing more writers or multiplayer. No direct component mutation of game records was found.           |
| Models                        | IDs and phases are explicit, and `Round` is a finite union. The original deck is already retained across rounds. An arithmetic cast previously advanced the round. Score presentation depended on an inferred service return type.                                                                                                                                     | Added `TeamScore` and typed round metadata. Round advancement now follows the typed `nextRound` policy without the cast. No duplicate original-deck field or schema migration was introduced.                             |
| Rules and utilities           | Round labels, descriptions, passing checks, card counts, and turn duration were scattered across service, validator, and templates. Turn duration was exported by saved-state validation, making a game command depend on a persistence-related module for domain policy. [shuffleCards](../web/src/app/core/utils/shuffle-cards.ts) is already pure and non-mutating. | Centralized executable policy in [game-rules.ts](../web/src/app/core/game-rules.ts); reused it in commands, restoration validation, gameplay, rules, and deck selection/management. Kept the shuffle utility unchanged.   |
| Shared code                   | [Scoreboard](../web/src/app/shared/scoreboard/scoreboard.ts) injected GameService, despite being presented as reusable shared UI.                                                                                                                                                                                                                                      | Converted it to a presentational component with a required typed `scores` input. Updated every caller; the component no longer knows about game services.                                                                 |
| Validation and error handling | [StorageService](../web/src/app/core/services/storage.service.ts) returns `null` for multiple read failures and silently ignores failed writes/removals. Consumers validate parsed data, which is good, but users cannot observe loss of persistence. UI and service name limits also differ.                                                                          | Documented follow-ups rather than changing failure UX or validation contracts during this refactor. Preserve in-memory play, but expose persistence outcomes and an explicit unsaved-progress notice.                     |
| Dead/unused code              | Old `.play-layout`, `.play-card`, `.countdown`, `.countdown span`, and mobile `.turn-info` styles had no template or TypeScript usage. No unused local TypeScript declarations were flagged.                                                                                                                                                                           | Removed only confirmed obsolete styles. No production TypeScript module is unreachable from bootstrap after refactoring. This does not claim every exported declaration or third-party dependency is removable.           |
| Naming and Angular practices  | Hyphenated page names, matching template/style names, standalone components, signals, modern control flow, and lazy routes are consistent. Component filenames without `.component` are not an anti-pattern under the current Angular Style Guide. Generic `validation.ts` and its placement under services are less descriptive.                                      | Preserved established naming. Explicitly enabled TypeScript `strict` and Angular `strictTemplates`; avoid mass renaming, barrel files, unnecessary NgModules, or an unneeded store library.                               |
| Testing organization          | Specs are colocated and domain coverage is strong, including reloads, corrupt saves, deadlines, shuffle sizes, all rounds, and source-deck edits. Page coverage is uneven; real-service game fixtures are repeated. No E2E framework, separate ESLint setup, or checked-in CI workflow exists.                                                                         | Added a colocated countdown spec and a phase-change cancellation integration case. Keep real-service integration coverage; plan fixture factories and a small browser/CI suite rather than reorganizing all tests.        |

### Important open issues

1. **Persistence observability:** blocked storage and quota failures must remain
   non-fatal to a live turn, but should produce an observable outcome. Do not
   replace the existing fallback with unconditional exceptions that stop play.
2. **Deep mutability:** read-only signals do not enforce read-only game records.
   Read-only types should be introduced across consumers, not bypassed with casts.
3. **Validation contracts:** player/team inputs allow 60 characters while service
   validation allows 80; the deck editor allows 80 while deck validation allows 120. The file picker caps bytes at 1 MB, while JSON import caps characters at
   300,000. Bytes and characters are different units, so those limits should not
   simply be replaced with the same number.
4. **Custom-deck identity:** saving a text-edited deck generates every card ID
   again, including unchanged names. Active games are safe because they retain a
   snapshot; stable identities for online deck editing require explicit rename,
   import-copy, and versioning semantics.
5. **Global CSS coupling:** shared selectors and `!important` Material overrides
   can affect unrelated pages. Dead rules are removed, but migrating remaining
   layout rules to feature styles/theme tokens needs visual regression coverage.

## Implemented refactors

### 1. One source of executable game policy

[game-rules.ts](../web/src/app/core/game-rules.ts) contains:

- `GAME_CARD_COUNT` and turn duration in milliseconds/seconds.
- A typed round list and `isRound()` guard for unknown restored data.
- Round labels, context-specific rule copy, passing policy, and the next round.

Game commands and restoration validation now consume the same policy. The rules
page renders the typed round list, and round summary derives its next-round copy
from the same record. Context-specific short handoff copy is retained rather than
forcing every screen to use the same verbose paragraph.

Completed-card counts on round summary come from the original deck. Final results
derive awarded points from scores rather than displaying a hard-coded 150.

### 2. A feature-local countdown boundary

[TurnCountdown](../web/src/app/pages/gameplay/turn-countdown/turn-countdown.ts)
owns cue progression, pending-timeout cancellation, its live region, focus trap,
initial focus, and animation styles. It emits `completed`; it does not inject
GameService, Router, TimerService, or audio.

Gameplay retains only a preparation flag and the command invoked on completion.
Audio remains enabled on the original button gesture, preserving browser audio
permission requirements. Cards are absent while preparation is active, and swipe
guards remain in place.

The contract remains 3, 2, and 1 for one second each, then GO! for 300 ms.
Only completion starts the full 60-second game timer. Destruction or a phase
change cancels the pending start; countdown state is intentionally not persisted.
Gameplay's controller decreases from 198 to 172 lines without relocating gesture
code merely to achieve a smaller file.

### 3. Presentation-only scoreboard

The scoreboard accepts `readonly TeamScore[]` through a required signal input.
The gameplay, round-summary, and final-results pages provide derived scores.
This is a narrow interface usable by another game mode or remote-game presenter
without importing the local game service.

### 4. Acyclic route dependencies

[game-path.ts](../web/src/app/core/game-path.ts) depends only on the game model.
Pages and route guards share it without importing each other. Existing guard and
phase mapping tests remain in place.

### 5. Explicit compiler safeguards and safe cleanup

TypeScript strictness and Angular strict template checks are now explicit in
[tsconfig.json](../web/tsconfig.json). Baseline TypeScript 6 already had effective
strict null/implicit-any checks: the absence of an explicit `strict` property was
not treated as proof that those checks were disabled.

Removed only CSS selectors whose usage was checked. No dependencies were added,
and no unrelated scaffolding or services were deleted.
The unused `.centered` layout rule was also removed after a usage check.

## Refactoring plan ordered by impact and risk

The first tranche is delivered. The remaining tranche prioritizes correctness
boundaries before folder cosmetics or speculative infrastructure.

### Delivered tranche

| Order | Change                                         | Impact | Risk                  | Validation                                                                   |
| ----- | ---------------------------------------------- | ------ | --------------------- | ---------------------------------------------------------------------------- |
| 1     | Centralize rules and remove round-advance cast | High   | Low                   | All game/restore/round-transition cases                                      |
| 2     | Give scoreboard a typed presentation input     | Medium | Low                   | All callers compile; real-service score rendering                            |
| 3     | Remove route/page import cycles                | Medium | Low                   | Phase/guard tests and import graph                                           |
| 4     | Extract countdown lifecycle and presentation   | Medium | Medium                | Exact timing, cancellation, all-round integration, responsive browser checks |
| 5     | Make compiler strictness explicit              | Medium | Low after compilation | Full application build and test suite                                        |
| 6     | Remove confirmed dead gameplay CSS             | Low    | Low                   | Usage searches and responsive browser checks                                 |

### Remaining tranche

| Order | Improvement                                  | Impact / risk                  | Scope and acceptance criteria                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Observable persistence results               | High / Medium                  | Expose read/write failure reasons and an unsaved-progress notice. Test blocked storage, quota, malformed JSON, and oversize writes while proving live turns still work.                                                                                          |
| 2     | Read-only domain records                     | High / Medium                  | Add read-only collections/nested records and clone external inputs at ownership boundaries. Compile all callers without escape casts; retain game snapshot/reload tests. Optional development freezing is a separate decision, not a requirement for production. |
| 3     | Shared validation contracts                  | Medium / Low-Medium            | Decide supported name limits and distinguish file bytes from JSON characters. Align UI guards and messages with domain validation; test actual boundaries, including non-ASCII JSON.                                                                             |
| 4     | Small automated browser suite and CI         | High / Medium                  | Add an approved E2E runner and CI test/build jobs. Cover setup -> handoff -> countdown -> timed turn, reload, both round transitions, and keyboard/mobile interactions. Do not replace deterministic unit tests with slow exhaustive E2E matrices.               |
| 5     | Deck editor browser boundary                 | Medium / Medium                | Extract file read/download operations into a deck-feature adapter; keep editor state and notifications in the page. Replace native confirmation only with an agreed accessible dialog flow and cancellation tests.                                               |
| 6     | Domain-local validation and feature grouping | Medium / Medium                | When game/deck features grow, move related models, commands, validators, and tests together. Use a mechanical move with updated imports and an acyclic graph; retain lazy standalone routes. No NgModule is required.                                            |
| 7     | Test fixture reuse and validator isolation   | Medium / Low                   | Reuse a small valid-game fixture factory in real-service tests. Keep malformed scenarios local, and preserve service restoration integration tests if pure validator tests are separated.                                                                        |
| 8     | Scope remaining global styles                | Medium / Medium                | Move feature layout rules out of global selectors; use Material/theme tokens for shared presentation. Check all pages at narrow widths and reduced motion.                                                                                                       |
| 9     | Stable custom-deck editing/versioning        | High for online sharing / High | Define identity semantics before changing the text editor. Preserve unchanged card IDs, version changes, and test copied imports, renames, deletion, and active-game snapshots.                                                                                  |
| 10    | Authoritative multiplayer engine and ports   | High for multiplayer / High    | Introduce a pure transition engine plus clock, persistence, transport, and game-event boundaries. The server owns command validation and deadlines; UI observes snapshots/events. Do this when there is a concrete transport/backend contract.                   |

## SOLID and Clean Architecture assessment

- **Single responsibility:** countdown owns a UI lifecycle; scoreboard renders
  supplied data; GameService orchestrates coherent game transitions. A service's
  line count alone does not justify splitting atomic state changes.
- **Open/closed:** typed round metadata supplies a clear policy extension point.
  This is not advertised as a runtime game-mode system; additional modes still
  require explicit model and invariant changes.
- **Liskov substitution:** there is no problematic inheritance hierarchy to
  repair. Do not introduce inheritance solely to satisfy a principle.
- **Interface segregation:** scoreboard consumes only scores; countdown emits
  only completion. Avoid requiring presentation widgets to know the whole game.
- **Dependency inversion:** rules/models/shuffle remain framework-independent.
  The remaining browser dependencies belong behind application/infrastructure
  ports when remote authority becomes necessary.
- **Clean Architecture:** the current design is a pragmatic modular application,
  not a fully isolated domain engine. Preserve its useful command boundary and
  extract domain/transport seams incrementally, without adding a redundant facade.

## Updated dependency diagram

```text
Bootstrap
  |-- App shell
  `-- Route configuration --lazy--> Pages
            |                         |
            `----> game-path <--------'
                      |
                   Game models

Game pages --commands/queries--> GameService
                                  |-- Game models / game-rules / shuffleCards
                                  |-- Saved-state validation
                                  `-- StorageService / TimerService / TurnSoundService

Gameplay --renders--> TurnCountdown --completed event--> Gameplay command
Pages --scores input--> Scoreboard --types only--> TeamScore
```

The diagram shows current dependencies, not a fictional implemented multiplayer
layer. Rules/models do not import Angular or infrastructure. Countdown and
scoreboard do not inject GameService.

## Updated folder structure

```text
docs/
  architecture-review.md
web/
  public/
  src/
    main.ts
    styles.scss
    app/
      app.ts / app.html / app.scss / app.spec.ts
      app.config.ts
      app.routes.ts / app.routes.spec.ts
      core/
        game-path.ts
        game-rules.ts
        models/
          game.models.ts
        services/
          game.service.ts / game.service.spec.ts
          game-state.validation.ts
          validation.ts
          deck.service.ts / deck.service.spec.ts
          storage.service.ts / storage.service.spec.ts
          timer.service.ts / timer.service.spec.ts
          turn-sound.service.ts / turn-sound.service.spec.ts
        utils/
          shuffle-cards.ts / shuffle-cards.spec.ts
      pages/
        home/
        team-setup/               Includes team-setup.spec.ts
        deck-selection/
        deck-management/
        gameplay/
          gameplay.ts / gameplay.html / gameplay.scss / gameplay.spec.ts
          turn-countdown/
            turn-countdown.ts
            turn-countdown.html
            turn-countdown.scss
            turn-countdown.spec.ts
        round-summary/            Includes round-summary.spec.ts
        final-results/
        rules/
      shared/
        scoreboard/
          scoreboard.ts / scoreboard.html / scoreboard.scss
```

Other page folders retain matching TypeScript, HTML, and SCSS files. Tests stay
colocated; there is no new generic components/services hierarchy or barrel layer.

## Verification

- Focused architecture suite: **75 tests passed across 5 files**.
- Full suite: **119 tests passed across 12 files**.
- Production build passed with explicit strict template checking; initial bundle
  was approximately **349 kB**, within the existing 500 kB warning budget.
- TypeScript unused-local/parameter audit passed.
- Import graph, including lazy imports: **zero cycles** after refactoring.
- Production-module reachability: **zero unreachable modules** from bootstrap.
- Browser smoke checks passed in all three rounds at **1280 px and 375 px**:
  fullscreen countdown, keyboard focus trapping, hidden cards/timer during
  preparation, a full 60-second start, both transitions, and score rendering.
- The rules page rendered all three round policies, and final results displayed
  the derived 150-point total.
- Scoped Prettier and Git whitespace checks passed.

Browser checks used valid seeded games and application commands to complete
rounds quickly, with actual buttons used for starting turns, guessing a card,
and continuing rounds. They are not a checked-in E2E suite. Existing test-origin
game storage was restored, temporary test storage was removed, and the temporary
development server was stopped.

## References

- [Angular Style Guide](https://angular.dev/style-guide): feature-oriented
  organization, colocated tests, consistent naming, and one concept per file.
- [Angular signals](https://angular.dev/guide/signals): signal ownership and
  read-only exposure do not imply deep immutability.
- [Angular compiler options](https://angular.dev/reference/configs/angular-compiler-options):
  template and dependency-injection checking.
- [Project README](../README.md): current setup, validation, persistence, and
  gameplay contracts.
