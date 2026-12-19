# Accessibility review

## Scope and limits

This review covers the application shell, home, rules, settings, team and deck
setup, countdown, gameplay, round summary and final results. It targets WCAG
2.2 A/AA issues in keyboard operation, focus, names and announcements, color
contrast, dialogs and text resizing. The automated checks exercise English and
selected Spanish states; they do not cover every state or locale.

This is not a WCAG conformance assessment. Automated checks cannot verify
announcement quality, meaningful focus order in all circumstances, every
color combination or usability with assistive technology. No physical device,
screen reader, forced-colors or real audio testing was performed in this review.

## Findings and changes

| Finding | Relevant WCAG criteria | Change and regression evidence |
| --- | --- | --- |
| Route changes could leave keyboard and screen-reader focus on the previous navigation control instead of the new content. | 2.4.3 Focus Order; 2.4.6 Headings and Labels | Subsequent route activations focus the destination heading, unless the destination has already placed focus. The first page load does not forcibly steal focus. E2E covers skip navigation, route changes and the final-results transition. |
| In WebKit on Windows, Tab could skip the skip-to-content link. | 2.1.1 Keyboard; 2.4.1 Bypass Blocks | The link has an explicit tab stop. Cross-browser E2E exercises Tab and keyboard activation. |
| The countdown advertised a modal while shell controls remained available behind it. Its focus outline had approximately 1.85:1 contrast against the purple background. | 2.1.1 Keyboard; 2.4.3 Focus Order; 2.4.7 Focus Visible; 1.4.11 Non-text Contrast | Shell controls are inert for the countdown lifetime; focus remains in the dialog and its outline is white. E2E checks inert state, focus wrapping and at least 3:1 outline contrast. |
| Replacing a card name while focus remained on Correct did not expose the new name as a live update. | 4.1.3 Status Messages | The current-card heading is a polite, atomic live region; E2E verifies its semantics and repeated keyboard guesses. Actual speech still needs manual verification. |
| Moving or removing a player could lose focus and gave no clear announcement of the roster change. | 2.4.3 Focus Order; 4.1.3 Status Messages | Focus follows a moved player or returns to the player input after removal. Localized status messages describe roster changes; E2E checks focus and messages. |
| Repeated deck action buttons had identical accessible names, making it difficult to identify their target out of context. Deleting a deck could also lose focus. | 2.4.6 Headings and Labels; 2.4.3 Focus Order; 4.1.2 Name, Role, Value | Localized action names include the deck name; deletion returns focus to the heading. E2E checks multiple decks and the deletion result. |
| The round-summary entrance fade could temporarily produce low text contrast. | 1.4.3 Contrast (Minimum) | The entrance animation no longer fades text from transparent. Axe scans the summary and expanded score details. |
| At landscape widths, the handoff heading's viewport-based font sizing did not scale proportionally when the root text size was doubled. | 1.4.4 Resize Text | Responsive sizes now use relative font units at each breakpoint. E2E verifies doubled heading size, visible countdown and usable controls at portrait and landscape phone sizes. |

## Open risks and recommended follow-up

1. **Timed turns (2.2.1 Timing Adjustable):** the 60-second limit is part of
   the rules. Assess whether the essential-timing exception applies and, if not,
   design a pre-game accommodation such as an equal longer turn for every team.
   Do not silently change competitive rules. The brief countdown and automatic
   transitions also need usability review.
2. **Screen readers and focus:** test current and supported versions of
   NVDA/Firefox, JAWS/Chrome and VoiceOver/Safari. Verify route headings,
   countdown announcements, repeated card names, timer, roster changes, errors,
   score disclosure and final winner. Check focus after cancellation, deletion,
   dialogs, reloads and failed storage operations.
3. **Visual and input modes:** manually test browser zoom, text-only resize,
   320 CSS-pixel reflow, forced colors/high contrast, reduced motion, physical
   keyboard and touch on small and large phones, tablets and landscape.
   Root-font-size tests are useful but do not replace browser zoom testing.
4. **Audio and timing:** test alarm audibility, muted/blocked audio and visual
   expiration cues on actual devices in a noisy social environment. Confirm
   players can perceive and operate the turn flow without relying on sound.
5. **Intermittent WebKit interaction:** one full-suite run did not enter the
   countdown after the enlarged-text Start Turn click. Five isolated repetitions
   and a subsequent complete accessibility-spec run passed; the cause remains
   unconfirmed. Investigate if it recurs rather than relying on retries.

## Automated checks

From `web`, install dependencies and Playwright browsers as described in the
[E2E guide](../web/e2e/README.md), then run:

```sh
npm run e2e:typecheck
npm run e2e -- --workers=1 accessibility.spec.ts
npm run storybook:test
```

The E2E spec runs axe with `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`
and `wcag22aa` tags on representative real pages and overlay states, plus
keyboard, focus, live-region, resize and contrast assertions. Storybook's
accessibility addon separately audits isolated stories. Address failures rather
than treating these scans as a substitute for the manual checks above.

The Material language selector has an explicit localized accessible name.
This avoids a Firefox renderer crash observed when axe checked the open
selector's automatically generated label; all browsers now run both selector
scans without disabling rules.

## Final mobile and accessibility release audit

The 2026-12-02 audit reviewed the staged application, including turn handoff,
the countdown dialog, active play, deck import collision choices and the
language selector. It does not validate the currently deployed release.

| Area | Evidence and result |
| --- | --- |
| Keyboard, focus and dialogs | Cross-browser tests exercise route focus, handoff, countdown focus trapping and inert background, guessing, deck import cancellation, and language-menu Escape, selection and focus restoration. The import choices are an inline region; replacement uses a native confirmation, not a custom modal. |
| Screen-reader semantics | Tests check the modal name and description, live card/status regions, timer role, scoreboard headers and localized control names. They do not prove announcements are intelligible or timely. |
| Contrast and forced colors | Axe scans representative English and Spanish pages and overlays. The countdown focus outline is checked for 3:1 contrast in normal colors and Chromium forced-colors emulation; the active Correct control's focus outline is also checked in that mode. Firefox/WebKit forced-colors tests are skipped, not passed. |
| Small and large phones, tablet | Automated viewport checks cover 320x568, 390x844, 844x390 and 768x1024 CSS pixels. They check countdown, timer, card visibility, controls and no page-level horizontal overflow. An active turn is also resized from portrait to landscape and the scoreboard is opened. |
| Touch targets | The small-phone audit found the native deck file picker at 21-22px high in Chromium/Firefox and Material deck buttons at 40px in Chromium. Deck buttons and the native file-picker button now have a minimum 44px height. Three-browser tests check their bounding boxes, gameplay actions and the language selector. The selector itself is checked against 24px, not a 44px target. |
| Enlarged text | The root font size is doubled at 320x568, 390x844 and 844x390; tests verify handoff text growth, countdown content, a usable action and page reflow. This is a text-resize simulation, not actual browser zoom. |
| Reduced motion | Tests request reduced motion and verify that the countdown animation is disabled and the card snap-back transition is effectively instantaneous. |
| Timed play | The timer is visible in the tested viewports, and existing tests cover the expiration notice and deadline recovery. The 60-second limit is not adjustable; the WCAG timing assessment and an accommodation decision remain open. |

Validation on the current worktree: 82 focused Playwright executions passed
across Chromium, Firefox and WebKit; two forced-colors executions were skipped
outside Chromium. Six deck-management Storybook tests passed. E2E typecheck,
lint, production build and bundle budgets passed. These checks ran locally,
not on an actual production deployment.

### Release limitations requiring a decision

The fixed timer and automatic countdown are not accepted as WCAG exceptions by
this audit; a product/accessibility owner must assess timing requirements and
decide whether an equal-duration accommodation is needed. Screen-reader
testing with NVDA, JAWS and VoiceOver; real 200% browser zoom; operating-system
high-contrast modes; physical touch devices; and audible and visual timer cues
in realistic conditions remain unverified. Complete these checks and record
any explicitly approved exceptions before claiming accessibility conformance
or broad mobile usability.

Run the focused automated checks from `web`:

```sh
npm run e2e -- accessibility.spec.ts mobile-layout.spec.ts internationalization.spec.ts decks.spec.ts home.spec.ts --workers=2
npm run storybook:test -- deck-management
```
