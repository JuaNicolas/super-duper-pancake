# Release and deployment readiness audit

Audit date: 2026-12-02. Repository and workflow observations are point-in-time
and should be rechecked before release.

**Protection update:** after this audit, branch and tag rulesets were configured.
See the current [repository protection summary](ci-cd.md#repository-protections);
the unprotected-branch and unprotected-tag findings below describe the earlier
snapshot. The other release and deployment findings remain open.

## Verdict

**Not ready for a reliable public release or production deployment.** The
latest committed main revision passed CI and produced a usable static artifact,
but the production environment is not configured, the new release and deploy
workflows have never run, and no rules currently apply to `main`. Production
hosting, cache headers, approval and rollback have not been verified.

The working tree also contains staged, uncommitted gameplay, import and
performance changes. The successful main run does **not** validate those
changes; they must be reviewed, committed and pass their own full CI before
being included in a release.

## Deployment readiness

| Area | Finding | Status |
| --- | --- | --- |
| CI build | Main commit `42c1556` passed [CI run 46777564764](https://github.com/JuaNicolas/super-duper-pancake/actions/runs/46777564764), including production build, bundle budgets, three browser jobs, Lighthouse and the CI gate. | Verified for that commit |
| Build artifact | That run contains `production-web` (30-day retention). Its downloaded 20 files include `index.html`, hashed JS/CSS, `_headers` and `_redirects`. | Verified |
| Deploy workflow | [Deploy workflow](../.github/workflows/deploy.yml) accepts a successful main-push CI run, checks repository, workflow, event, status, ancestry and downloads that run's artifact. It packages and publishes via the Netlify API. | Reviewed, not executed |
| Environment | GitHub lists only the `copilot` environment, not `production`. No repository-level Actions variables or secrets are configured. Organization-level settings and an independent Netlify site were not inspected. | Blocker |
| Actual deployment | No GitHub deployment records or runs of the Netlify deployment workflow were found. This does not prove that no separately managed Netlify site exists. | Not verified |
| Routing and refresh | The downloaded artifact was served locally with an SPA fallback. Direct `/rules`, browser refresh, navigation to settings and referenced JS/CSS loading succeeded in Chromium, Firefox and WebKit with no page errors. | Local only |
| Netlify routing | The artifact contains `/* /index.html 200` in [`_redirects`](../web/public/_redirects). The local server does not implement Netlify's redirect engine. | Production test required |
| Cache and assets | The artifact has hashed production JS/CSS and [`_headers`](../web/public/_headers) requests HTML revalidation and one-year immutable JS/CSS. Local serving does not apply Netlify headers; actual headers for `/`, `/rules`, `/index.html` and assets remain unverified. | Production test required |
| Publication checks | The deploy script waits for Netlify readiness and checks that `/` and `/rules` return successful responses containing `<app-root>`. Mocked tooling tests passed, including failure cases. These HTTP checks do not execute JavaScript, check assets, refresh a browser, validate caching or test game persistence. | Partial |
| Rollback | The workflow can deploy an older successful main artifact while it exists; Netlify deployment history is an alternative. Publishing occurs before smoke checks, so a failed smoke test does not automatically undo a live deploy. | Procedure exists; not rehearsed |

`npm run test:tooling` passed all seven tests locally, including four mocked
deployment-script tests. Locally created ZIP and tar.gz archives of the
downloaded CI artifact were extracted and all 20 files matched by SHA-256.
This tests archive contents, not the Linux GitHub release job or Netlify API.

## Release readiness

The [release workflow](../.github/workflows/release.yml) is triggered by `v*`
tags. It checks its version pattern and main ancestry, finds an exact-commit
main-push CI run, waits for success, downloads `production-web`, generates ZIP
and tar.gz archives, `SHA256SUMS` and provenance, and creates a GitHub release
with generated notes. A hyphenated tag is marked as a prerelease; release and
deployment are separate operations.

No runs of this workflow were found. The existing public `v0` release has
generated notes but no assets and predates this workflow; `v0` does not match
its version pattern. Consequently tag triggers, generated notes for a new
version, checksums, provenance and archive publication are **not verified
end-to-end**. GitHub's generated release notes provide a change list and link,
but there is no maintained changelog file or defined review policy for release
notes. The package version remains `0.0.0` and the workflow does not check it
against the tag. Decide whether package version must track releases and
document the policy.

Production artifacts expire after 30 days. Release archives are longer-lived,
but the deployment workflow only accepts a CI run artifact, not a release
archive. Rehearse a rollback within the retention window and define a
longer-term recovery path before relying on old releases.

## Missing protections and release blockers

1. **Critical — no effective protection on `main`.** The branch-protection API
   reports it unprotected, and the API for rules applying to `main` returns
   none. An active ruleset named `Master` exists but has no included refs and
   therefore does not protect `main`. Configure a targeted ruleset requiring
   pull requests, review and resolved conversations, dismissal of stale
   approvals, the **CI gate** check, and appropriate merge-queue/up-to-date
   policy; prohibit force pushes and deletion. Restrict bypasses and protect
   workflow changes with ownership/review where feasible.
2. **Critical — production environment absent.** Create the `production`
   GitHub environment, configure main-only deployment, required reviewers and
   no self-review where supported, then provision scoped
   `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` there. Confirm token access and
   protect its rotation; never put the token in source or logs. Configure a
   Netlify site and disable any independent Git auto-publishing that could
   bypass the approval process.
3. **High — tag protection absent.** No tag ruleset was listed. Restrict
   creation, update and deletion of release tags to authorized maintainers;
   verify that rules actually match `v*`.
4. **High — production and release execution untested.** Exercise the exact
   release and deploy paths on a non-production site and a designated
   prerelease first. The current workflow targets a `production` environment;
   a safe staging rehearsal needs a separately configured site and explicit
   staging procedure, not a production deployment disguised as a test.
5. **High — persistent scanning and alert gates incomplete.** Repository
   Dependabot security updates, secret scanning and push protection report
   disabled; the Dependabot alerts API also reports alerts disabled. The CI
   lockfile audit, Gitleaks and CodeQL jobs exist, but successful analysis is
   not an alert-resolution gate. Two open CodeQL alerts were returned for
   main, including one medium-severity alert; review and resolve or explicitly
   accept them before release. Enable available native protections and
   configure a code-scanning merge policy where supported.
6. **High — new changes lack release evidence.** The staged worktree differs
   from the successful main SHA. Do not tag or deploy it until it is committed,
   reviewed, merged and validated by a successful main-push run.

## Missing production validations

Before approving production, test the exact selected artifact against a
separate Netlify staging site and then smoke-test the live production URL:

- Load `/` and direct deep links including `/rules`; refresh each and verify
  correct rendered content and HTTP status.
- Check all JS/CSS and lazy-loaded route assets, MIME types, HTTPS and absence
  of browser console errors. Exercise navigation, language selection,
  localStorage recovery and a representative game flow.
- Inspect actual `Cache-Control` and security headers for `/`, `/index.html`,
  `/rules`, hashed JS and CSS. Verify HTML revalidation and immutable caching
  for hashed assets, including after publishing a different build and after
  rollback; do not infer Netlify behavior from local `sirv`.
- Check the target domain, TLS, redirects and Netlify publication settings.
  Verify that the smoke test reaches the intended deployment, not another
  site or stale cached response.
- Rehearse rollback and test a previously open browser tab that loads a lazy
  route after a new deploy. Record the known-good deploy ID, artifact
  provenance and recovery owner.
- Add browser-based post-deploy checks and cache/header assertions to the
  pipeline once a safe staging environment exists. Define monitoring and a
  response owner for failures after publication.

## Recommended release procedure

1. Configure and verify protections, environment, site and permissions above.
   Review open alerts and release notes; confirm a rollback owner and a known
   good deploy. Decide the package-version/changelog policy.
2. Review and merge the desired changes. Wait for a **successful main-push**
   CI run for the exact release commit. Record its SHA, run ID and artifact
   expiry; inspect the CI gate, browser, security and performance results.
3. Rehearse deployment, browser refresh, cache behavior and rollback on a
   separately configured staging site using that exact artifact. Verify
   checksums and provenance. Do not deploy from an unvalidated build.
4. Create an authorized semantic prerelease tag on that exact validated main
   commit. Verify the release workflow succeeds, downloads the intended
   artifact, marks the release as a prerelease, publishes both archives,
   checksums and provenance, and generates accurate notes. Independently
   download and verify the checksums; edit notes to include breaking changes,
   known issues and rollback instructions.
5. After approval, dispatch **Deploy Netlify production** from `main` with the
   validated CI run ID. Approve the protected environment, verify the recorded
   commit and site, and perform the production checks above. If publication
   succeeded but verification failed, inspect Netlify history before retrying;
   roll back to the known-good deploy and recheck rather than assuming failure
   prevented publication.
6. Once the release candidate is accepted, tag the exact validated commit
   with the final version, verify the final release and published assets, and
   communicate the release and rollback details. A tag does not deploy the app.
