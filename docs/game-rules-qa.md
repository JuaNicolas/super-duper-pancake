# Game rules: QA compliance review

## Scope and reference

Reviewed the current shared-screen implementation against the published
[Time's Up! Party rules](https://cdn.svc.asmodee.net/production-rprod/storage/downloads/games/times-up-party/tup-party-rules-en-uk-1631177413p06DF.pdf)
and the publisher's [game overview](https://www.rprod.com/en/games/times-up-party).
These sources describe a particular edition; other editions and house rules may
differ. The application is a two-team, character-card adaptation, not a claim
that every optional mode of the physical game is implemented.

The original review did not change production behavior. Subsequent updates
addressed R1, R2, R4 and production cross-tab coordination for R5. R3 remains
the documented project variant; expected-failure tests retain the official
handoff comparison and the uncoordinated service-only R5 reproduction.

## Compliance matrix

| Area | Assessment |
| --- | --- |
| Three rounds | Three ordered rounds with describe, one-word and mime phases. A round completes after all its cards are scored. |
| Teams and players | Two to five teams alternate, including at a round boundary. Each team has at least two players, games have at most 20 players total, and each team advances its own clue-giver roster. |
| Timer lifecycle | A stopped handoff and 3.3-second preparation precede each turn. The turn uses an absolute deadline, rejects actions at/after that deadline and resumes or expires on reload. Clock rollback restarts the affected turn: R4. |
| Passing | Round-one pass is blocked; rounds two and three set passed and missed cards aside for the rest of the turn. Exhausting eligible cards ends the turn without completing the round unless every card was scored. |
| Scoring | One point per marked-correct card; live and finished-turn scores are derived from card IDs. Set-aside cards cannot score in the same turn. Players must enforce spoken answers and clue legality themselves. |
| Round transition | Emptying the round ends the turn, advances team/player rotation, stops the timer and shows a summary. Continuing begins the next round at handoff, not with a running timer. |
| Deck reset | Rounds two and three reuse the original selected card IDs; subsequent source-deck edits do not change the game. |
| Visibility | The normal handoff/countdown UI conceals the active card, then reveals it to the clue giver. A shared screen, client-side state and storage cannot enforce secrecy against a determined player. Round-one card handoff differs from the reference: R3. |
| End game | Exhausting round three ends the game; totals across rounds determine the winner and equal totals are shown as a tie. The publisher's overview establishes highest total as winner; it does not specify a tie-breaker. |
| Recovery and consistency | Reload preserves the deadline and set-aside cards and closes an expired turn once. Older active turns migrate from their pass history. A clock rollback preserves progress; a browser lock serializes tabs: R4 and R5. Browser storage is not a backup. |

### Explicit product variants, not incidental defects

- The publisher's Party edition uses **40 cards** and **30-second** turns; this
  app explicitly selects **50** and uses **60 seconds**. It also does not offer
  the initial private card review/exchange described for that edition.
- The app requires two to five teams with at least two players each and caps
  the total roster at 20. It starts team 1 and has no optional individual-
  scoring variant. Players may use two or three teams with larger rosters.
- The app supports ending a turn early, a pre-turn countdown, and a tie result.
  These are product choices; do not silently change them during bug fixes.
- Round-one handoff deliberately protects the last-displayed card according to
  the [project's rules](../README.md); this conflicts with the reference and is
  separately tracked as R3. Product must choose whether to retain the house rule
  or add an explicit official-rules mode.

## Identified defects and recommended fixes

### R1 — Passed cards return in the same turn (high; fixed)

**Original defect:** in round 2 or 3, passing a card and marking every other
available card correct made the passed card current again for the same team.
With one remaining card, passing left that card visible and allowed repeated
passes without progress.

The official rules set skipped or missed cards aside until the turn ends.
The former [`pass()`](../web/src/app/core/services/game.service.ts) appended
the card to the same queue, and `correct()` ended a turn only when the entire
round's remaining set was empty.

**Fix:** each turn records passed and missed IDs; the remaining round deck
continues to include all unscored cards, while selection excludes the turn's
set-aside IDs. When no eligible cards remain, the turn ends and rotates once.
The next turn shuffles all unscored cards, including those set aside. A lone
card that is passed or missed therefore ends the turn immediately.

On recovery, old active turns without missed-guess data are validated first.
Any previously passed, still-unscored cards are excluded for the rest of that
turn; duplicate old pass events and any already-scored cards remain in the
history. If none are eligible, the turn closes once. Scores, remaining cards
and the original deadline otherwise remain unchanged. Completed old turns
are retained without rewriting their history.

**Regression coverage:** passing tests for both later rounds, the single-card
boundary, early endings, timeout, legacy migration and refresh in
[`game.service.spec.ts`](../web/src/app/core/services/game.service.spec.ts)
and [`completion.spec.ts`](../web/e2e/tests/completion.spec.ts).

### R2 — Single-guess rule omitted from round instructions (medium; fixed)

In the reference, the team gets one guess per card in rounds 2 and 3. The
previous English and Spanish descriptions omitted that limit. The app has no
speech recognition and cannot reliably verify spoken guesses, so this is not
a claim that the client can prevent all abuse.

**Fix:** rules and handoff screens explain the one-guess limit in English and
Spanish. A Wrong guess action sets the card aside without scoring it. The UI
explicitly tells players that they must enforce spoken guesses themselves.

**Regression coverage:** passing language and service tests cover both later
rounds, and browser tests exercise the wrong-guess action and recovery.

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

R1 and R2 expected failures have been converted to passing tests. Two expected
failures remain: R3's comparison with the official round-one handoff and R5's
uncoordinated service-only reproduction. The production browser path uses the
exclusive lock tested by Playwright. `it.fails` accepts any thrown failure, so
these tests are not proof that the underlying limitation is resolved.

Unit, component and browser tests cover three-round flow, rotation, deadlines,
set-aside cards, migration, persistence and results; they do not prove every
play session. The R3 variant and shared-device trust limits remain.
