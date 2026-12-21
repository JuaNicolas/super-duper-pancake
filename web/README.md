# PartyCards

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

To start a local development server, run:

```bash
npm start
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
npm run build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Microsoft Clarity

Set the public Clarity project ID in `web/.env` for local development:

```dotenv
CLARITY_PROJECT_ID=yourprojectid
```

`npm start`, `npm run build`, `npm run build:ci`, and `npm run watch` read this
file. An existing `CLARITY_PROJECT_ID` environment variable takes precedence;
for the GitHub Actions production artifact, set the repository variable
`CLARITY_PROJECT_ID`. Restart or rebuild after changing it. The ID is embedded
in the browser bundle and is not a secret; no other `.env` values are embedded.
If the ID is absent, analytics is disabled.

The app asks for permission before loading Clarity. Once allowed, it sends an
`app_start` custom event on each page load and grants analytics storage, not ad
storage. The choice is saved in browser storage and can be changed in Settings;
withdrawing consent reloads the page to stop the SDK. Changes are also observed
by other open tabs. Clarity's dashboard may take time to show events.

After consent, the app sends these fixed-name custom events:

- Navigation: `view_home`, `view_team_setup`, `view_deck_selection`, `view_decks`,
  `view_gameplay`, `view_round_summary`, `view_final_results`, `view_rules`,
  `view_settings`.
- Setup: `game_created`, `game_resumed`, `player_added`, `player_removed`,
  `teams_balanced`, `player_moved`, `teams_configured`, `game_started`.
- Play: `turn_started`, `card_correct`, `card_passed`, `card_missed`,
  `turn_finished`, `turn_expired`, `round_completed`, `round_started`,
  `game_completed`, `sound_enable_requested`.
- Decks and settings: `deck_edit_started`, `deck_copy_started`, `deck_created`,
  `deck_updated`, `deck_deleted`, `deck_imported`, `deck_import_cancelled`,
  `deck_exported`, `language_changed`.

These custom events do not include player names, deck names, card contents or
URLs. Clarity session recordings are separate; review its masking configuration
to protect sensitive page content.

`ClarityService` wraps the SDK for additional events, tags and identifiers.
Avoid sending personal or sensitive data and review Microsoft's masking,
privacy and consent guidance for your deployment.

## Running unit tests

See the [testing pyramid](../docs/testing-pyramid.md) for which behaviors belong
in unit, Storybook/component and E2E tests, and the current coverage audit.

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

Install the Playwright browsers and run the cross-browser E2E suite:

```bash
npm run e2e:install
npm run e2e:typecheck
npm run e2e
```

The suite covers Chromium, Firefox, and WebKit and manages its own development
server. Use `npm run e2e:report` for the HTML report. See the
[E2E guide](e2e/README.md) for fixtures, page objects, debugging, and CI integration.

## Storybook and component testing

```sh
npm run storybook
npm run storybook:typecheck
npm run storybook:build
npm run storybook:test
```

Install Chromium with `npx playwright install --with-deps chromium` before browser
component tests. See the [component testing guide](../docs/component-testing.md)
for the state inventory, interaction/accessibility testing, visual baselines and
how to develop new stories.

## Additional Resources

See the [CI/CD guide](../docs/ci-cd.md) for quality commands, coverage and
performance budgets, GitHub Actions, manual Netlify deployment, releases and
repository protection settings.

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
