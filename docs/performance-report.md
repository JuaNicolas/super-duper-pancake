# Homepage performance investigation

## Findings

The failing [main CI run](https://github.com/JuaNicolas/super-duper-pancake/actions/runs/46727528022)
recorded TBT of 364, 320 and 338 ms (median 338 ms) against the 300 ms budget.
Its Lighthouse reports attributed a 376 ms long task to the initial main
bundle; main-bundle script evaluation was approximately 351-352 ms per run.
This identifies startup JavaScript as the principal measured contributor, not
an accessibility failure. A later [main run](https://github.com/JuaNicolas/super-duper-pancake/actions/runs/46777564764)
passed with 230, 359 and 237 ms (median 237 ms); the outlier demonstrates
substantial runner variation. These runs used different revisions and are not
a controlled before/after comparison.

The original current-worktree production bundle included Material button,
toolbar, ripple and CDK accessibility code in the initial chunk even though
routes are already lazy-loaded. The shell's button imports made that code eager.
The home page also loaded Material cards and buttons. The shell and home now
use native buttons/links and lightweight theme-token styles, leaving Material
components in the lazy feature routes. Native controls retain browser keyboard
behavior and visible focus; they intentionally do not reproduce Material ripples.

Other observations:

- Angular core/router and both translation catalogs remain in the initial
  bundle. Transloco is a runtime dependency; deferring catalogs would complicate
  synchronous localization and persisted-language startup, so it was not
  changed without evidence of a separate bottleneck.
- Storybook has its own build and does not appear in the homepage audit network
  requests. Its development dependencies and build warnings are not evidence
  of Storybook code in the production bundle.
- Gameplay state and UI use signals and computed values. No change-detection
  loop was identified by these homepage measurements; the audit does not
  establish gameplay rendering performance.
- Game restoration and validation can synchronously process saved state at
  startup. The measured audits used a clean homepage, so they do not measure
  large saved games. Deck shuffling occurs on game actions, not in this clean
  initial load. Profile representative persisted games separately before
  changing recovery or event handling.
- Route-level splitting already exists. Further deferred views or changes to
  signals are not warranted by this trace alone.

## Measurements

Local measurements used a Windows machine, Node 26, Playwright Chromium, the
production `build:ci` output and the existing three-run mobile-simulated
Lighthouse configuration. Measurements are lab results, not field data.
Bundle sizes include the other changes present in the worktree.

| Metric | Before | After, first set | After, repeat set | Final build |
| --- | ---: | ---: | ---: | ---: |
| Initial JS/CSS bytes | 422,742 | 346,500 | 346,500 | 346,519 |
| Total JavaScript gzip bytes | 196,486 | 196,188 | 196,196 | 196,196 |
| TBT samples, ms | 203, 246, 190 | 199, 253, 177 | 185, 215, 162 | 166, 167, 154 |
| Median TBT, ms | 203 | 199 | 185 | 166 |
| Median main-bundle script evaluation, ms | 284 | 245 | 260 | 253 |
| Median LCP, ms | 2,277 | 1,853 | 1,873 | 1,856 |
| Median performance score | 0.95 | 0.97 | 0.97 | 0.97 |
| Median CLS | 0 | 0 | 0 | 0 |

Initial JS/CSS fell by 76,223 bytes (18.0%); most JavaScript was deferred,
not removed from the application. The local TBT medians improved by 4-37 ms,
smaller than the variation between individual runs. The data therefore does not
prove that the 300 ms gate will pass consistently on GitHub runners.
The production bundle check and all three local Lighthouse sets passed all current
assertions. Focused Chromium, Firefox and WebKit accessibility, mobile,
navigation and recovery tests also passed.

## Recommendation and validation

Keep the 300 ms median TBT limit for now; do not raise it based on a single
failed run or treat this local result as a guaranteed CI fix. After these
changes are committed and run in GitHub CI, inspect the uploaded reports from
several comparable main/PR runs on the same runner configuration. If failures
persist, compare main-thread traces, runner load and cold-start timings, and
consider a controlled budget change only with a documented distribution and
product performance target. A larger run count can reduce median noise but
increases CI time and does not fix a genuinely slow application.

The release workflow distributes the exact artifact of a successful main CI
run; it does not rebuild or separately audit a release candidate. A local
production build passed the budgets, but this uncommitted revision has not been
validated on the Linux/Node 24 GitHub runner or as an actual release artifact.
CI validation of the exact committed revision is still required. Lighthouse
only covers the homepage; add persisted-game and gameplay profiling and real
user measurements before making broader performance claims.
