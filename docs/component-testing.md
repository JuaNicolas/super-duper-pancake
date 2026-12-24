# Component development and testing

## Run the component library

From `web`, using the application's supported Node.js version:

```sh
npm ci
npx playwright install --with-deps chromium
npm run storybook
```

Open `http://localhost:6006`. Storybook provides interactive controls, generated
component API documentation, the interaction debugger and accessibility results.
The Angular/Vite framework supports the app's standalone components and zoneless
change detection. Storybook is development tooling only; stories and their
providers are excluded from the application build.

```sh
npm run storybook:typecheck
npm run storybook:build
npm run storybook:test
npm run storybook:test:watch
npm run storybook:test -- src/app/shared/language-selector/language-selector.stories.ts
```

The static library is written to `web/storybook-static` (ignored by Git).
`storybook:test` uses Vitest's Playwright-backed Chromium browser. It renders
every story, executes its play function, and fails on accessibility violations.
No running Storybook server is needed for component tests. Keep Angular CLI
unit tests on `npm test`; the separate Storybook config does not replace them.

Storybook 11 automatically applies the preview and registered addons to Vitest;
do not add a setup file calling `setProjectAnnotations` again.
Keep the configuration named `web/vitest.config.mts`: Storybook's test panel
discovers standard Vitest config names, independently of the npm test scripts.
Use the panel's run-tests control to run the same stories inside Storybook.

## Layers of protection

The [testing pyramid](testing-pyramid.md) documents the coverage audit and why
isolated UI variants live here rather than in cross-browser E2E. The library
currently contains 64 stories across 15 groups; not every rendered state needs
its own play function.

| Layer            | Responsibility                                                                     | Command                                                                   |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Unit/integration | Service rules, persistence validation, swipes, Angular bindings and lifecycle      | `npm test -- --watch=false`                                               |
| Storybook        | Isolated supported states, component outputs, keyboard/focus behavior, WCAG audits | `npm run storybook:test`                                                  |
| Visual           | Approved desktop/mobile appearances of stable stories                              | `npm run storybook:visual`                                                |
| E2E              | Actual navigation, storage recovery, full three-round gameplay in three browsers   | `npm run e2e`                                                             |
| Build/type-check | Production isolation, templates and strongly typed story contracts                 | `npm run build`, `npm run storybook:build`, `npm run storybook:typecheck` |

Timer, card, team selector, language selector, handoff and countdown presentation
are standalone components used by the real application. State mutation remains
in the existing page controllers and `GameService`. The countdown controller
still owns its timers and cleanup; its extracted presentation accepts a static
step, so visual stories never race a running timer.

Buttons are the actual Angular Material button variants, not a competing button
abstraction. Form stories render the application's real player/deck forms.
Screen stories render the real round-summary, final-results and gameplay pages.

## State inventory and applicability

Every component group has a default story. Mobile stories are supplied for all
layout-bearing groups; the live countdown uses the presentation's mobile story.
Only supported, meaningful states are represented:

| Component group      | Stories/states                                                     | Loading / empty / error applicability                                                    |
| -------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Buttons              | Default, disabled, mobile; activation and tab order                | Synchronous actions; loading/empty/error are not button states                           |
| Timer                | Default, stopped, expired, mobile; start/stop/real expiry          | Expired is the supported terminal state; no asynchronous data loading                    |
| Card                 | Default, hidden, revealed, empty, mobile, reveal/hide interaction  | No card and hidden card omit secret data from the DOM; no fetch/error state              |
| Team selector        | Default, empty, odd roster, mobile; move-player output             | No network loading; invalid team composition is handled by the player form               |
| Deck selection       | Default, insufficient cards, selection error, mobile               | Synchronous local decks; minimum-card and command errors are supported, no loading state |
| Scoreboard           | Default, empty, zero scores, mobile                                | Input-only projection; no fetch/error state                                              |
| Turn confirmation    | Default, disabled, round-two/three rules, mobile                   | Valid team/player data is a gameplay prerequisite, not a loading/error state             |
| Countdown dialog     | Default (3), 2, 1, GO, mobile; ARIA/focus-trap checks              | Finite local countdown, with no loading/empty/error state                                |
| Live countdown       | Default; emits completion exactly once                             | Timing integration only; not a visual baseline                                           |
| Turn flow            | Default, mobile, confirmation-to-card, passing in rounds two/three | Confirms readiness before countdown; repeated Enter cannot skip it                       |
| Round summary        | Default, no guesses for second team, round two, mobile             | Empty per-team statistics are supported; missing game is route-guarded                   |
| Final results        | Both winners, tie, mobile                                          | Empty/missing game is route-guarded; scores are derived, not asynchronously fetched      |
| Language selector    | Default, mouse switch, keyboard switch, mobile                     | Bundled catalogs; no loading/empty/error state                                           |
| Player form controls | Default, empty, error, filled/moved/removed roster, mobile         | Required-name and minimum-team errors use the real application validation                |
| Deck editor controls | Default, empty, error, pasted import/recovery, mobile              | Malformed JSON produces the real alert; no artificial network loading                    |

There are no fake loading spinners, error flags, or success-shaped fallback data
added just to populate the story catalog. New states should be added when the
product actually supports them.

The countdown is the application's custom modal. It is represented by the
**Countdown dialog** stories. Browser-native `window.confirm` prompts for deleting
decks or replacing a game cannot be rendered inside Storybook's canvas; their
behavior belongs to E2E tests, not a fabricated Material dialog.

## Adding a story

Colocate `component.stories.ts` with its component under `src/app`, following the
existing feature folders. Use `satisfies Meta<Component>` and `StoryObj<Component>`
so input signals and outputs are checked rather than cast.

```ts
import type { Meta, StoryObj } from "@storybook/angular-vite";
import { expect, within } from "storybook/test";
import { Scoreboard } from "./scoreboard";

const meta = {
  title: "Shared/Scoreboard",
  component: Scoreboard,
  args: { scores: [] },
} satisfies Meta<Scoreboard>;
export default meta;
type Story = StoryObj<Scoreboard>;

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("table", { name: "Team scoreboard" }),
    ).toBeVisible();
  },
};
```

Shared configuration is in `web/.storybook`. The preview applies the production
SCSS theme, a main landmark, desktop/mobile viewport presets and strict
accessibility checks. Do not copy these decorators into every story.

- Use `createDeck`, `createTeams` and `createGameState` under
  `src/app/testing` instead of duplicating game data. The saved-state builder is
  also used by E2E and is checked against production persistence validation.
- `testing/storybook/providers.ts` supplies fresh in-memory storage, bundled
  translations, a harmless router destination and silent audio. Storybook never
  reads, clears or overwrites the user's real saved games or language.
- Use `withGame(state)` for page stories. It runs the real `GameService` with a
  legal history; it does not invent independent score counters or stub gameplay
  commands. Use stable IDs, names and historical timestamps.
- Use `withGame(state, decks)` to seed fresh custom decks for selection stories;
  these records also remain in memory and never touch browser storage.
- Small story-only hosts may connect existing service commands or demonstrate
  input/output changes; do not duplicate production markup or business rules.
- Use `fn()` for outputs that a play function asserts. Use role/name selectors
  and `within(canvasElement)`. Material options live in the document overlay,
  so scope option queries to `canvasElement.ownerDocument.body`.
- Await interactions, `findByRole`, or `waitFor`. Never insert arbitrary sleeps.
  The live countdown test waits for its output; timer expiry runs a deliberately
  short real deadline instead of waiting a whole turn.
- Prefer `userEvent`. CDK's keyboard manager reads `keyCode` on synthetic events;
  the language-selector keyboard story explicitly supplies it with `fireEvent`.
- Keep animations and real timers out of visual fixtures. Mark live/timing
  interaction stories `!visual`, and use static presentation stories for captures.

## Accessibility

`@storybook/addon-a11y` checks WCAG 2 A/AA, 2.1 A/AA and 2.2 AA with `test: 'error'`.
In Storybook, expand **Component tests**, check **Accessibility**, and start the
test run to include audits in the panel's results. This UI option is separate
from CLI/CI runs: `npm run storybook:test` already includes the accessibility
checks and fails on violations.
Contrast checking remains enabled. Browser tests request reduced motion so axe
inspects settled styles rather than a transient disabled-to-enabled transition.
The same theme is used in the app and Storybook; no test-only contrast overrides
hide application issues.

Play functions additionally verify:

- Named timers and progress bars with their numeric ARIA value.
- Semantic scoreboard headers and scopes.
- Countdown dialog name, modal flag, description and forward/reverse focus trap.
- Initial focus on the handoff heading and revealed card.
- Button activation/tab order, disabled controls and accidental Enter protection.
- Language selection, translated labels, focus return and document language.

These are automated checks, not accessibility certification. Also manually check
screen-reader announcements, touch targets, zoom, forced colors and reduced
motion. Axe cannot prove every WCAG criterion or every background-image contrast.

The audits exposed the team-switch button's label-in-name mismatch. Its localized
accessible name includes the visible “Switch team” / “Cambiar de equipo” text;
the label now identifies the next-team destination.

## Visual regression workflow

`playwright.storybook.config.ts` runs selected stable iframe stories at 1280×900
and 390×844, with English locale, light colors, reduced motion and font readiness.
It manages its own Storybook process; if reusing a local server, ensure it is this
project's current instance. Failure screenshots and traces go to
`web/storybook-test-results`; the HTML report goes to `web/storybook-report`.
These outputs are ignored and separate from E2E output, so the two runners do not
delete each other's diagnostics. Open the visual report with
`npx playwright show-report storybook-report` from `web`.

```sh
# Initial generation or an intentional, reviewed appearance update
npm run storybook:visual:update

# Compare against approved baselines
npm run storybook:visual
```

Baselines live under `web/component-tests/__screenshots__/<platform>/<project>`.
They are allowed by Git, unlike generated failure screenshots. Initial baseline
images are not supplied: generate them on the OS/browser environment that will
own visual comparisons, inspect them, and commit approved images. Never blindly
update snapshots to silence failures. Windows and Linux render fonts differently;
use one pinned CI environment for merge-blocking comparisons. A fresh CI run
without approved baselines should fail rather than implicitly accept screenshots.

The explicit story list in `component-tests/visual.spec.ts` keeps snapshots away
from live clocks, randomly shuffled card order and browser-native dialogs. Add a
new stable story there when it becomes part of the visual contract. The list
covers controls, terminal/empty states, dialogs, forms and result screens.
Visual snapshots supplement interaction/a11y checks; they do not prove behavior.

No hosted visual service or third-party upload is configured. A hosted service
can be evaluated separately if desired; the local Playwright workflow is usable
without accounts or tokens.

## Continuous integration

[CI](../.github/workflows/ci.yml) checks story types in the quality job, then
installs Chromium, builds the static library and runs all interaction and
accessibility tests on full runs. It uploads the library, JUnit output
(`web/reports/storybook.xml`) and failure diagnostics for 14 days.
Require the aggregate **CI gate** check; see the [CI/CD guide](ci-cd.md).

After generating and approving Linux visual baselines, add
`npm run storybook:visual` to that workflow. Visual comparisons are deliberately
not merge-blocking before a baseline review. Do not regenerate baselines in CI.
Production-build and unit-test jobs remain independent safeguards.
