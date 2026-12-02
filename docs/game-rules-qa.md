# Game rules: QA compliance review

## Scope and reference

Reviewed the current shared-screen implementation against the published
[Time's Up! Party rules](https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/times-up-party/tup-party-rules-en-uk-1631177413p06DF.pdf)
and the publisher's [game overview](https://www.rprod.com/en/games/times-up-party).
These sources describe a particular edition; other editions and house rules may
differ. The application is a two-team, character-card adaptation, not a claim
that every optional mode of the physical game is implemented.

The original review did not change production behavior. A later recovery update
addressed R4 and R5 in the application; the rules issues R1–R3 remain open.
Expected-failure tests document the remaining defects and the uncoordinated
service-only R5 reproduction.

## Compliance matrix

| Area | Assessment |
| --- | --- |
| Three rounds | Three ordered rounds with describe, one-word and mime phases. A round completes after all its cards are scored. |
| Teams and players | Teams alternate, including at a round boundary. Each team advances its own clue-giver roster, including unequal 3/2 rosters. The physical rules allow more than two teams; this app deliberately supports two. |
| Timer lifecycle | A stopped handoff and 3.3-second preparation precede each turn. The turn uses an absolute deadline, rejects actions at/after that deadline and resumes or expires on reload. Clock rollback restarts the affected turn: R4. |
| Passing | Round-one pass is blocked; rounds two and three allow it without an immediate point. Passed cards can incorrectly reappear in the same turn: R1. |
| Scoring | One point per marked-correct card; live and finished-turn scores are derived from card IDs. The application cannot determine whether a spoken answer was actually correct or a clue legal. R1 permits scoring a previously passed card within the same turn. |
| Round transition | Emptying the round ends the turn, advances team/player rotation, stops the timer and shows a summary. Continuing begins the next round at handoff, not with a running timer. |
| Deck reset | Rounds two and three reuse the original selected card IDs; subsequent source-deck edits do not change the game. |
| Visibility | The normal handoff/countdown UI conceals the active card, then reveals it to the clue giver. A shared screen, client-side state and storage cannot enforce secrecy against a determined player. Round-one card handoff differs from the reference: R3. |
| End game | Exhausting round three ends the game; totals across rounds determine the winner and equal totals are shown as a tie. The publisher's overview establishes highest total as winner; it does not specify a tie-breaker. |
| Recovery and consistency | Reload preserves an ordinary active deadline and closes an expired turn once. A clock rollback preserves progress; a browser lock serializes tabs: R4 and R5. Browser storage is not a backup. |

### Explicit product variants, not incidental defects

- The publisher's Party edition uses **40 cards** and **30-second** turns; this
  app explicitly selects **50** and uses **60 seconds**. It also does not offer
  the initial private card review/exchange described for that edition.
- The app requires exactly two balanced teams, starts team 1, and has no optional
  individual-scoring variant. The publisher allows different-sized teams and
  players choose the starting team.
- The app supports ending a turn early, a pre-turn countdown, and a tie result.
  These are product choices; do not silently change them during bug fixes.
- Round-one handoff deliberately protects the last-displayed card according to
  the [project's rules](../README.md); this conflicts with the reference and is
  separately tracked as R3. Product must choose whether to retain the house rule
  or add an explicit official-rules mode.

## Identified defects and recommended fixes

### R1 — Passed cards return in the same turn (high)

**Reproduce:** in round 2 or 3, pass a card and mark every other available
card correct. The passed card becomes current again and can be marked correct
by the same team. With one remaining card, passing leaves that same card visible
and the turn continues. This also permits repeated passes without progress.

The official rules set skipped or missed cards aside until the turn ends.
[`pass()`](../web/src/app/core/services/game.service.ts) instead appends the
card to the same queue, and `correct()` ends a turn only when the entire
round's remaining set is empty. The existing suite explicitly tests the current
behavior, so a rules fix must update those conflicting expectations.

**Recommendation:** model unattempted and set-aside cards separately within a
turn. When no eligible cards remain, end the turn, retain the set-aside cards
for the round, rotate once, and restore/shuffle them for the next turn. Do not
mistake an empty eligible queue for completion of the round. Persist and
validate the new representation, including an explicit migration policy for
saved games. Treat a wrong answer or illegal clue according to the agreed
edition and provide an explicit, discoverable control or instruction.

**Regression coverage:** expected failures for both later rounds and the
single-card boundary in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts).

### R2 — Single-guess rule omitted from round instructions (medium)

In the reference, the team gets one guess per card in rounds 2 and 3. The
English and Spanish descriptions mention clue and pass limits but omit the
guess limit. Players can reasonably take multiple guesses and then press
**Correct**. The app has no speech recognition and cannot reliably verify
spoken guesses, so this is not a claim that the client can prevent all abuse.

**Recommendation:** explain the one-guess/wrong-answer consequence in both
languages on the rules and handoff screens; offer a clear missed-guess action
sharing R1's set-aside behavior. Retain the explicit player-enforcement
disclosure. Update accessible labels and translated catalog parity tests.

**Regression coverage:** four expected failures check the current description
for each language and both later rounds in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts).
Extend those checks to the handoff and interaction when implementing the UI.

### R3 — Round-one unfinished card is not handed to the next team (medium; intentional variant)

The reference says the next team continues the current card after a round-one
timeout. The application shuffles every turn and actively avoids opening with
the last displayed card where another exists. This is an intentional,
documented product rule, but it is **not compliant with the selected reference**.
It affects which team sees a card, so it is more than a cosmetic difference.

**Recommendation:** decide whether official fidelity or the existing house rule
is desired. If official fidelity wins, preserve the current card on round-one
timeout and remove only the conflicting shuffle/protection behavior; keep the
later-round reset semantics separate. If the house rule stays, label the variant
clearly and remove or replace the official-expectation test after that decision.

**Regression coverage:** the expected-failure timeout/handoff test in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts).

### R4 — Clock rollback can delete a valid game (high)

**Update:** game recovery now preserves scores and cards, restarting an affected
active turn with a full timer after a backward clock change. It also rebases
completed-turn timestamps when needed. The device clock remains untrusted.

**Original defect:** a clock correction before a saved turn's start made the
validator reject the game and delete it on reload. An offline client cannot
establish trustworthy elapsed time across reloads or defeat deliberate clock
manipulation without an external trusted time source.

**Regression coverage:** backward-clock recovery during live play, between turns
and after reload in [`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts)
and [`resilience.spec.ts`](../web/e2e/tests/resilience.spec.ts).

### R5 — Multiple tabs can silently overwrite progress (high)

**Update:** the application now requires an exclusive Web Lock before restoring
or changing game state. Additional tabs wait for the owner and reload the latest
saved state on acquisition. The uncoordinated service-only regression remains an
expected failure; cross-tab behavior is covered in browser E2E tests.

**Original defect:** two independently running tabs could score from stale
state and overwrite newer progress. A read-then-write revision check alone is
not atomic across tabs.

**Regression coverage:** expected-failure test with independently scoped game,
timer and storage services sharing localStorage in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts).
It reproduces the uncoordinated lost update. The
[`resilience.spec.ts`](../web/e2e/tests/resilience.spec.ts) browser test verifies
waiting and resumption after the owning tab closes.

## Fair-play and integrity limits

- Anyone holding the screen can see the answer and press **Correct**, pass,
  end early or let teammates view cards. Players enforce spoken clues and
  guesses; the app has no adjudication or undo for accidental scoring.
- The complete deck, score history and active turn live in client memory and
  localStorage. Browser developer tools or direct storage edits can reveal
  cards or construct a different internally consistent game. Validation
  rejects many malformed records, but is not an authenticity or anti-cheat
  boundary. Do not present localStorage validation as tamper-proof.
- Device-clock manipulation can extend or shorten a turn. In-memory timer and
  reload resilience do not provide trusted time or multi-user synchronization.
- A future competitive/multiplayer mode needs a server-authoritative game state,
  clocks and scoped card visibility, plus authentication and adjudication.

## Regression execution and status

Run from `web/`:

```sh
npm test -- --watch=false --include src/app/core/services/game.service.spec.ts
npm test -- --watch=false
```

The original tests used Vitest `it.fails`: 10 expected failures covered the five
issues above. They were also run temporarily as ordinary tests to verify that
each fails at the intended assertion, then restored to expected-failure status.
`it.fails` accepts any thrown failure, so it is not a substitute for fixing the
defect; investigate unexpected failure causes when changing these paths. When
a fix or product decision is made, replace each relevant `it.fails` with a
normal passing test and update the contradictory legacy tests and this report.

R4 now has passing regression tests; nine expected failures remain, including
the uncoordinated service-only R5 reproduction. Existing
unit, component and browser tests cover the normal three-round flow, rotation,
deadline, persistence and results; they do not prove all possible play sessions.
The requested guarantee is not currently met: the documented defects and
shared-device trust limits remain.
