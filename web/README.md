# PartyCards

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

To start a local development server, run:

```bash
ng serve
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
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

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
