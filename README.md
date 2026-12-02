# super-duper-pancake

Time's Up Web Edition

A shared-screen party card game built with Angular 22, standalone components,
lazy-loaded routing, Signals, Angular Material, TypeScript, and SCSS.

## Run locally

Use Node.js 24 LTS (see `.node-version`) and npm.

```sh
cd web
npm ci
npm start
```

Open `http://localhost:4200`. For production, run `npm run build` in `web`;
deploy `web/dist/party-cards/browser` on a static host configured to serve
`index.html` for client-side routes.

## Validate

From `web`:

```sh
npm test -- --watch=false
npm run test:coverage
npm run typecheck
npm run lint
npm run format:check
npm run check:cycles
npm run check:dead-code
npm run test:tooling
npm run build:ci
npm run check:bundle
```

Tests use the Angular CLI's Vitest runner. CI also checks story/E2E types,
Storybook interactions/accessibility, three-browser production E2E, Lighthouse
and security. See the [CI/CD guide](docs/ci-cd.md) for the architecture review,
coverage/bundle budgets, branch protection, manual Netlify deployment and
validated-artifact releases.

See the [testing pyramid](docs/testing-pyramid.md) for current coverage ownership,
the unit/component/E2E review, reduced browser suite and remaining risk gaps.

Playwright covers the complete game experience on Chromium, Firefox, and WebKit.
From `web`, run `npm run e2e:install`, `npm run e2e:typecheck`, then `npm run e2e`.
See the [E2E guide](web/e2e/README.md) for architecture, HTML reports, failure traces,
feature coverage, and the included GitHub Actions workflow.

Storybook is the standalone component catalog. From `web`, run `npm run storybook`
to develop components, `npm run storybook:test` for browser interactions and strict
accessibility checks, and `npm run storybook:build` for the static library.
See the [component testing guide](docs/component-testing.md) for supported states,
new-story conventions, visual regression preparation, and CI integration.

`test:coverage` generates HTML, LCOV and JSON summaries in `web/coverage/party-cards`
and enforces 80/75/80/80 statements/branches/functions/lines thresholds.
It includes application TypeScript and excludes tests, stories and test-only
builders. These metrics cover represented test sources,
not every untested route. See the [test-suite review](docs/testing-review.md)
for the coverage assessment, added edge cases, factories, and future strategy.

## Game recovery

Game progress, scores, custom decks and the selected language are stored locally
in the browser. Refresh or reopen the same browser profile and use **Resume saved
game**. An active turn keeps its original deadline, so it can expire while the
game is closed. If a backward device-clock change is detected during play or
the saved turn's start is in the future on reload, the active turn restarts
with a full timer while its cards and scores are retained. Offline clock
changes cannot always be detected across a browser restart.

Only one tab can use the application at a time; other tabs wait and resume
automatically after the first closes. This requires the Web Locks API and a
secure context (HTTPS or localhost). If storage is unavailable or full, the app
warns that recent changes may not survive a refresh. Unreadable game and deck
records are preserved instead of silently deleted; replacing an unreadable game
requires confirmation.

Browser storage is not a backup: clearing site data, private browsing, a lost
profile or device, and browser eviction can permanently remove it. Games do not
sync across profiles or devices. Incomplete team-setup form entries are not saved.
Export custom decks for a portable backup.

## Internationalization

English and Spanish are available from **Settings** in the main navigation.
Without a saved selection, the primary browser locale determines the language:
regional locales such as `es-MX` use Spanish; unsupported locales use English.
An explicit selection overrides the browser locale and is persisted using the
existing storage service under `party-cards.language.v1`.

Changes apply immediately, including navigation, document titles, accessibility
labels, round rules, countdowns, errors, and success messages. Switching language
does not restart a turn, alter its deadline, or change the deck, scores, player
names, team names, or character names. Entered names and deck content are game
data, not UI translations. Newly created default team names use the current
language.

[TranslationService](web/src/app/core/i18n/translation.service.ts) isolates
Transloco from the rest of the application. Templates use
[TranslatePipe](web/src/app/shared/translate.pipe.ts); controllers and services
use typed translation keys. Visible feedback uses `translatedMessage()` so an
already-displayed error or success message also updates when language changes.
Known service failures retain their translation key and parameters; unexpected
browser failures show a localized fallback rather than raw exception text.

[en.json](web/src/app/core/i18n/en.json) and
[es.json](web/src/app/core/i18n/es.json) are bundled, avoiding translation-loading
requests or key flashes during a switch. To add a language, create a catalog with
the same keys and interpolation parameters, import/register it in the service's
catalog map, and add its code and language-name key to the language registry.
Settings options are generated from that registry. Catalog-parity tests and
TypeScript key checking protect missing translations.

## Project structure

```text
web/
  public/                        Static assets
  src/
    app/
      app.config.ts              Application providers
      app.routes.ts              Lazy-loaded routes and phase guards
      core/
        i18n/                    Translation abstraction, catalogs, live route titles
        game-rules.ts            Card count, turn duration, typed round policies
        game-path.ts             Phase-to-route mapping without route imports
        models/game.models.ts    Player, Team, CharacterCard, Deck, Round,
                                 TeamScore, Turn, and GameState interfaces
        services/
          game.service.ts        Authoritative game transitions and scores
          timer.service.ts       Absolute-deadline countdown
          turn-sound.service.ts  End-of-turn audio alert
          storage.service.ts     Best-effort localStorage access
          deck.service.ts        Built-in and custom decks, JSON validation
        utils/shuffle-cards.ts    Non-mutating Fisher-Yates shuffle
      pages/
        home/
        team-setup/
        deck-selection/
        deck-management/
        gameplay/
          turn-countdown/        Preparation cues, focus, and timeout cleanup
        round-summary/
        final-results/
        rules/
        settings/                Runtime language selection
      shared/
        translate.pipe.ts        Library-independent reactive template translations
        scoreboard/              Accessible score table with a required scores input
      testing/game-fixtures.ts   Test-only data factories and game scenario builders
    styles.scss                  Material theme and responsive layouts
```

See the [architecture review](docs/architecture-review.md) for findings,
implemented refactors, the impact/risk-ordered plan, and the updated dependency
and folder diagrams. TypeScript and Angular template strictness are explicitly
enabled. GameService remains the game command/state boundary; presentation
components do not own game transitions.

## Playing and persistence

Add at least four players, create balanced teams, and choose a deck with at
least 50 characters. Exactly 50 cards are selected once at game start and stored
as the original game deck. Rounds two and three reset their remaining card IDs
from this stored selection; no new cards are selected or generated. Card IDs
and character names stay unchanged, even if the source deck is edited or the
game is reloaded. Teams alternate turns and rotate clue givers. Each correct
answer awards one point. Unsolved cards return; passing is disabled in round one.
Before every turn, a confirmation screen shows the round, team, and clue giver.
Pass the device to that player; cards stay hidden and the timer stays stopped
until they press Start Turn. A fullscreen 3, 2, 1 countdown follows, with each
number shown for one second and GO! shown for 300 ms. Cards remain hidden and
the full 60-second turn starts only after GO! finishes. The countdown respects
reduced-motion settings; leaving or refreshing during it returns to confirmation
without starting a turn. The confirmation screen returns after each turn ends.
At the start of every turn in all three rounds, only the remaining cards are
shuffled using Fisher-Yates. Their order changes whenever at least two cards
remain; guessed cards stay out until the next round. With two cards, changing
the order necessarily swaps them; with one card, no different order is possible.
The last card visible when a turn ends is saved, including when time expires.
The next turn cannot start with that card unless only one card remains.
This protection survives refreshes and round transitions. Refreshing or
resuming an active turn preserves its card order. Older saved games begin
tracking the last displayed card when their next turn ends.
Clue restrictions are enforced by players, not speech recognition.

After rounds one and two, a transition screen shows the completed round,
each team's round score and game total, and expandable lists of their guessed
cards. It explains the next round's one-word or mime-only rules. Start Next
Round restores the original deck and opens the handoff screen; it does not
start the timer. Completion animations respect reduced-motion settings.

During a turn, use Correct or Pass, or swipe right for correct and left to pass.
Passing is disabled in round one. In rounds two and three, each card gets one
spoken guess: use Wrong guess after an incorrect answer. Players enforce this
limit themselves. Passed and missed cards are set aside until the turn ends;
they cannot be scored during that turn. If every remaining card is set aside,
the turn ends immediately and the next team gets those cards. This includes
passing the only available card. Refreshing preserves the set-aside cards and
the original deadline. Older active turns are migrated by setting aside any
previously passed cards that are still unscored; existing scores and pass
history remain intact. The timer continues if you open the rules or leave the page.
When time runs out, three short beeps play and a visual alert appears until
dismissed or the next turn starts. The alert also appears if a turn expired
while the page was closed, and respects reduced-motion settings. Sound depends
on the device volume and browser audio permissions; after refreshing an active
turn, tap Enable sound to allow the alarm. Browsers may suspend audio or timers
while the page is in the background.

Progress and custom decks are saved in this browser's localStorage when
available. Refreshing does not restart an active 60-second deadline.
Blocked storage or exhausted quota falls back to in-memory play; progress
then cannot be guaranteed across refreshes. Clearing browser data removes
saved games and custom decks. No credentials or personal accounts are used.

Custom decks can be edited, deleted, and imported/exported as JSON:

```json
{
  "id": "my-deck",
  "name": "Game night",
  "cards": [{ "id": "character-1", "name": "Sherlock Holmes" }]
}
```

Small decks can be saved while being edited, but cannot be played until they
contain 50 characters. Imports are marked as imported. If an ID already exists,
choose **Import as copy** to keep both decks, **Replace existing deck** and
confirm to overwrite the named custom deck, or **Cancel import**. The built-in
deck cannot be replaced. If the stored collection changed in another tab,
reload before importing. Imports require successful browser storage and do not
change the collection if saving fails. Downloads contain deck data, including
import provenance when present, not game progress.
Custom collections are limited to 50 decks, 1,000 cards per deck, and
2,000,000 serialized characters in total. Oversized saves are rejected
without changing the existing collection.

## Future multiplayer support

Components read signal state and invoke GameService commands rather than
mutating game records. Stable player, team, card, and turn IDs and explicit
turn deadlines provide a boundary for a future authoritative server and
transport adapter. This release is local shared-screen play only; online
multiplayer would require server-side command validation, authenticated
sessions, synchronization, and an authoritative clock.
