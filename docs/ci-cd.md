# CI/CD architecture and operations

## Review: risks and changes

The previous independent unit/build, Storybook and E2E workflows repeated setup,
did not share a production artifact, and tested E2E against the development
server. There were no enforced coverage floors, comprehensive static checks,
bundle-growth/performance budgets, dependency/secret scanning or controlled
production-release workflow.

The replacement uses [CI](../.github/workflows/ci.yml),
[security](../.github/workflows/security.yml),
[manual Netlify deployment](../.github/workflows/deploy.yml), and
[tag releases](../.github/workflows/release.yml).
No deployment credentials or production site are provisioned by this change.

```text
Classify changes
  +-- Quality --------------------+--> Storybook build + interactions + a11y
  +-- Unit + coverage             |
  +-- Production build + budgets -+--> E2E: Chromium | Firefox | WebKit
  |                               +--> Lighthouse
  +-- Security: audit | dependency review | secrets | CodeQL
                                      |
                                   CI gate

Successful main push --> immutable production-web artifact
  +-- manual approval --> Netlify production --> readiness + deep-link smoke
  +-- v* tag ---------> versioned GitHub release archives + checksums
```

Quality and build failures block dependent browser work. Independent jobs stay
parallel to provide useful feedback, rather than cancelling unrelated diagnostics.
Browser matrix failures do not cancel the other browsers.

## Event policy and required checks

| Event | Validation |
| --- | --- |
| Feature push, no open PR | Quality, unit coverage, production build/budgets |
| Feature push with open PR | Delegates to PR validation, avoiding duplicate work |
| Pull request / merge queue | Full quality, unit, build, Storybook/a11y, three browsers, Lighthouse and security |
| Main push / manual CI | Full validation, even when only documentation changed |
| Documentation-only PR | Scope classification and security; application jobs explicitly skip |
| Weekly security schedule | Lockfile audit, complete-history secrets and CodeQL |
| `v*` tag | Release existing validated main artifact; never deploy automatically |

There are no workflow-level path filters: required checks still resolve for
documentation changes. Changes inside `web/`, `.github/`, `.node-version` or
`netlify.toml` require application validation, except Markdown-only changes.
This is a single-app filter, not speculative per-test dependency selection.
Extend it before adding a backend or another application.

Require **CI gate** on `main`, not individual matrix names or skipped jobs.
Feature push runs use **Feature gate** so a lighter head-commit check cannot
satisfy the required full PR check. The final gate rejects failed or cancelled
prerequisites. New commits cancel obsolete CI runs.

### Repository protections

As of 2026-12-02, the active
[branch ruleset](https://github.com/JuaNicolas/super-duper-pancake/rules/28529723)
targets `main` and `release/*` branches, including nested release branches. It
requires a pull request, one approval, resolved conversations and the GitHub
Actions **CI gate** check on an up-to-date branch; new pushes dismiss stale
approvals. Direct pushes, force pushes and deletion are blocked. No bypass
actors are configured. PR authors cannot approve their own changes, so an
independent reviewer must be available.

The [release-tag ruleset](https://github.com/JuaNicolas/super-duper-pancake/rules/28529724)
prevents updating or deleting `v*` tags without a ruleset bypass. No bypass
actors are configured. It intentionally permits creating new version tags;
anyone with sufficient repository write permission may create one. Review who
has write access and restrict release-tag creation to authorized releasers if
the repository's release policy requires it. Repository administrators can
change rulesets, so protect and audit administrative access.

GitHub's effective-rules API confirms the branch rules match `main`, a
`release/1.0` example and a nested `release/v1/rc` example, but not a feature
branch. Existing PRs report `REVIEW_REQUIRED`. No destructive push or tag
operation was performed. Before release, verify a real PR cannot merge with a
missing approval, failed check or unresolved conversation, and that it can
merge after independent approval and the required check pass. Verify the
matching tag rules in GitHub settings without modifying a released tag.

The older `Master` ruleset has no matching refs and was left unchanged. The
required aggregate check follows the workflow's change classification:
documentation-only PRs may intentionally skip application jobs. A passing gate
does not imply that every job ran.

Additional recommended repository rules/settings:

- Protect workflow, dependency and deployment changes with code-owner reviews
  where feasible. Consider a merge queue using the included `merge_group` trigger.
- Enable dependency graph, Dependabot alerts/security updates, native secret
  scanning and push protection where available.
- Enable advanced CodeQL setup using this workflow. The repository reported
  CodeQL default setup as **not configured** during this review; if subsequently
  enabled, disable default setup before enabling conflicting advanced analysis.
- Add a code-scanning merge rule for CodeQL high/critical security alerts.
  Successful analysis/upload alone does **not** make new findings fail CI.
- Restrict release-tag creation and release publication rights to authorized
  maintainers.
- Protect the `production` environment: main-only deployment branches, required
  reviewers and prevention of self-review where the repository plan supports it.
  Without environment protection, manual dispatch alone is not an approval gate.
- Require approval for external-contributor workflow runs. No workflow uses
  `pull_request_target` or gives production secrets to PR jobs.

Repository settings are recommendations, not automatically applied changes.

## Runtime, installs and caches

[`.node-version`](../.node-version) selects Node 24 LTS. The shared
[setup action](../.github/actions/setup-web/action.yml) runs
`npm ci --no-audit --fund=false`, using the committed lockfile and npm download
cache. Auditing is a separate blocking security job, not repeated in each install.

Only unit/build jobs opt into Angular's compilation cache. Its key separates
jobs and includes the runtime line, lockfile, compiler/build configuration and
sources; compatible source changes can restore an incremental cache. Angular's
cache is enabled for local and CI environments.

Do not cache `node_modules`, test results or browser installations. Browser
packages and OS libraries are installed for the locked Playwright version.
Action revisions are SHA-pinned; Dependabot proposes weekly grouped npm and
GitHub Actions updates. Review peer-coupled Angular, Storybook and Vitest updates
together; don't force incompatible peers or auto-merge major updates.

## Quality and coverage

From `web/`, after `npm ci`:

```sh
npm run format:check
npm run typecheck
npm run e2e:typecheck
npm run storybook:typecheck
npm run lint
npm run check:cycles
npm run check:dead-code
npm run test:tooling
npm run test:coverage
npm run build:ci
npm run check:bundle
```

ESLint checks TypeScript, JavaScript and Angular templates, including inline
templates. Formatting preserves platform line endings. Dependency-cruiser rejects
runtime import cycles from the application entrypoint; compiler checks own import
resolution. Knip checks the app, tests, stories and tooling dependency graph for
unused files, exports and dependencies; it is not proof that every tested export
is used in production.

Angular/Vitest enforce global statements **80%**, branches **75%**, functions
**80%**, lines **80%**. Coverage includes application TypeScript, excluding specs,
stories and test infrastructure. Templates and Storybook tests are not included
in these unit percentages. Covered-source instrumentation is not proof that all
untested routes/files are measured. Keep behavioral gap reviews from the
[testing pyramid](testing-pyramid.md); don't substitute coverage quotas for them.

At validation: **221 unit tests**, **64 component stories**, **11 E2E scenarios
across three browsers (33 executions)**. Measured unit coverage:
statements 94.67%, branches 94.70%, functions 89.69%, lines 95.93%.
The TypeScript-only coverage scope differs from the earlier historical review,
so those percentages are not directly comparable.

## Production performance budgets

`build:ci` emits Angular build metadata and the static application.
`check:bundle` follows initial static imports once, excludes lazy imports from
the initial metric, sums compressed JavaScript across all chunks, and checks
every deployed asset. The approved baseline in
[`performance-budget.json`](../web/performance-budget.json) is **409,759 initial
bytes** and **190,700 total JavaScript gzip bytes**.

| Gate | Warning | Failure |
| --- | ---: | ---: |
| Initial JS/CSS | >500,000 bytes | >750,000 bytes |
| All JavaScript gzip | -- | >300,000 bytes |
| Individual deployed asset | >500,000 bytes | >1,000,000 bytes |
| Growth against committed baseline | >10% | >20% |

Angular also enforces initial/style budgets. Growth comparisons are against an
approved committed baseline, not a downloaded last-PR build. After a justified
change, rebuild and run `npm run check:bundle -- --update-baseline` locally;
review the JSON diff and retain absolute limits. CI refuses baseline generation.

Lighthouse audits the production homepage with three runs and median assertions:
performance score >=0.80, LCP <=3,000 ms, TBT <=300 ms, CLS <=0.10. Reports stay
in GitHub artifacts, with no public Lighthouse storage upload. For local runs,
set `CHROME_PATH` to an installed Chrome/Playwright Chromium executable and run
`npm run performance` after building. These are lab smoke budgets, not field
Core Web Vitals or proof of gameplay performance. Add representative gameplay
and mobile field measurements when there is a measured need.
See the [performance investigation](performance-report.md) for the TBT
analysis, measured optimization and CI validation limitations.

## Artifacts and diagnostics

| Artifact | Contents | Retention |
| --- | --- | --- |
| `production-web` | Exactly the built static deployment files | 30 days |
| `unit-coverage` | HTML, LCOV and JSON coverage | 14 days |
| `bundle-analysis` | Angular stats and measured budget JSON | 14 days |
| `storybook-library-and-results` | Static catalog, JUnit and failure screenshots when produced | 14 days |
| `playwright-<browser>` | HTML report, failed-attempt traces and screenshots | 14 days |
| `lighthouse-reports` | Local Lighthouse HTML/JSON | 14 days |
| `dependency-audit` | Full lockfile audit JSON | 14 days |
| `quality-diagnostics` / `redacted-secret-scan` | ESLint JSON / redacted Gitleaks SARIF | 7 days |

Coverage, lint annotations, bundle metrics and final results appear in job
summaries. Diagnostic uploads run after failures unless the run is cancelled.
Playwright uses two workers per browser job; failed-attempt traces remain even
when a retry passes. Investigate flakes instead of increasing retries.
Static Storybook and tested stories are separate validations; tests execute
through its Vitest browser integration. Visual comparisons remain opt-in until
reviewed Linux baselines exist.

Reports/traces can contain entered game data: respect artifact access/retention,
use synthetic fixtures, and do not upload them to public report services.

## Netlify production deployment

1. Create a Netlify site and disable automatic Git publishing/builds. GitHub CI
   owns builds; otherwise Netlify could bypass this manual deployment policy.
2. Create GitHub environment **production** and configure the protections above.
3. Add environment secret **NETLIFY_AUTH_TOKEN** and environment variable
   **NETLIFY_SITE_ID** (Netlify project/site ID). Use a suitably scoped automation
   identity and rotate its token. Never add credentials to files or build args.
4. Merge the workflows and obtain a successful **main push** CI run.
5. Dispatch **Deploy Netlify production** from `main`, supplying that run's
   numeric `run_id`; approve the environment deployment.

The workflow verifies repository, workflow path, main push event, successful
conclusion and main ancestry before accessing deployment secrets. It downloads
that exact run's `production-web` artifact, never rebuilds it, ZIP-publishes via
Netlify's API, polls readiness with bounded requests, and checks `/` and `/rules`
on the production HTTPS URL. Deployments serialize and are not cancelled by newer
requests. The job summary records commit, URL and deploy ID.

`public/_redirects` supplies the SPA fallback. `public/_headers` adds security
headers, HTML revalidation and long-lived JS/CSS caching; current production
JS/CSS filenames are content-hashed. Revisit these rules before introducing
unversioned scripts, service workers, embedded views or a different host.

If publication succeeds but smoke checks fail, CI reports failure; it cannot
atomically undo a live deploy. Roll back immediately in Netlify's deploy history
by publishing a known-good deploy, or dispatch a previous validated main run
while its artifact exists. Investigate the failed deploy and re-run smoke checks.
Do not automatically retry the publication POST after an uncertain network
failure: inspect Netlify deploy history first to avoid duplicate live changes.

## Releases

Push a semantic-version tag such as `v1.2.3` or `v1.3.0-rc.1` on a commit already
validated by a main push. The release workflow checks main ancestry, finds the
exact-commit CI run, waits for success, and downloads its production artifact.
No newer commit or fresh build is silently substituted.

GitHub releases contain versioned ZIP/tar.gz archives, `SHA256SUMS`, and provenance
with commit and validation-run URL. Prerelease suffixes produce prereleases.
Releases never deploy. An expired/deleted CI artifact causes an explicit failure:
rerun the original main push CI run for that SHA if available, then rerun the
release. Do not tag an unrelated new build to conceal lost provenance.
Release archives provide longer-lived distribution than short-lived CI artifacts.

## Security boundaries and scaling

PR dependency review and full-lockfile npm audit fail on high/critical issues.
Gitleaks scans Git history with redacted output using a checksum-pinned binary.
CodeQL analyzes JS/TS without executing an application build. Fork PRs have no
deployment secrets; GitHub's token and code-scanning rules still govern uploads.
Scheduled scans catch advisories introduced without repository changes.

Repeated isolated installs are intentional: never share mutable `node_modules`
between concurrent jobs. Cold-cache/browser downloads and CodeQL are likely
remaining bottlenecks; measure GitHub job duration and cache-hit rates before
adding custom runners or more cache layers. Local success does not establish a
Linux/Node-24 runner baseline. Workflows passed actionlint syntax/expression
checks; ShellCheck was unavailable locally. GitHub-only actions, environment
approvals and real deployment still need their first remote run after
configuration. Local npm audit found no vulnerabilities; the redacted Git-history
scan found no leaks across 26 existing commits (uncommitted files are not history).

As the project grows:

- Shard E2E only when duration justifies it; merge blob reports and preserve
  isolated fixtures. Don't split this small suite into more install-heavy jobs.
- Keep cheap state-machine/unit checks at the bottom of the pyramid and
  interactions/a11y in Storybook. Keep browser/storage/navigation contracts E2E.
- Add i18n catalog checks/language journeys when adding locales; existing unit
  tests and language-persistence E2E run today.
- For multiplayer, add independent server quality/build jobs, API and WebSocket
  contract tests, disposable integration services, authenticated-session and
  reconnect tests, and an authoritative-clock test environment. Don't depend on
  a shared mutable staging backend.
- Expand the change classifier before introducing new workspaces. Only adopt
  affected-test execution after a reliable dependency graph proves its safety.
