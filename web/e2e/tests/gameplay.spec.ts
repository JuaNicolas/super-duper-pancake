import { test, expect } from '../fixtures/test';
import { createGameState, TEST_TIME } from '../data/factories';
import { readGame } from '../utils/storage';
import { setGameTime } from '../utils/clock';

test.use({ savedGame: createGameState() });

test('confirms readiness, counts down and only then reveals a card', async ({ game, page }) => {
  await game.goto();
  await page.clock.pauseAt(TEST_TIME + 60_000);
  await page.getByRole('button', { name: 'Start Turn', exact: true }).click();
  // Let Angular render the dialog without allowing wall time to consume GO's 300ms.
  await page.clock.runFor(50);
  await expect(game.countdown).toBeVisible();
  await expect(game.countdown).toContainText('3');
  await expect(game.card).toBeHidden();
  await expect(game.timer).toBeHidden();
  expect((await readGame(page)).turn).toBeNull();
  for (const numeral of ['2', '1', 'GO!']) {
    await page.clock.runFor(1000);
    await expect(game.countdown).toContainText(numeral);
    await expect(game.card).toBeHidden();
    expect((await readGame(page)).turn).toBeNull();
  }
  await page.clock.runFor(350);
  await expect(game.countdown).toBeHidden();
  await expect(game.card).toHaveText(/Character \d+/);
  await expect(game.timer).toHaveText('60s');
  const state = await readGame(page);
  expect(state.turn?.endsAt! - state.turn?.startedAt!).toBe(60_000);
});

test('scores a correct guess once and prohibits passing in round one', async ({ game, page }) => {
  await game.goto();
  await game.startTurn();
  await expect(game.pass).toBeDisabled();
  await expect(
    page.getByText('Passing is not allowed in round one.', { exact: true }),
  ).toBeVisible();
  const before = await readGame(page);
  await game.correct.click();
  await expect(page.getByRole('status')).toHaveText('49 / 50 cards remaining');
  const after = await readGame(page);
  expect(after.turn?.correctCardIds).toEqual([before.currentCardId]);
  expect(after.remainingCardIds).not.toContain(before.currentCardId);
  expect(after.currentCardId).not.toBe(before.currentCardId);
});

test('expires the timer and hands off without scoring the unsolved card', async ({
  game,
  page,
}) => {
  await game.goto();
  await game.startTurn();
  await game.correct.click();
  const active = await readGame(page);
  const deadline = active.turn!.endsAt;
  await setGameTime(page, deadline - 1000);
  await expect(game.timer).toHaveText('1s');
  await setGameTime(page, deadline);
  await expect(page.getByRole('alert')).toContainText("Time's up!");
  await expect(game.handoff).toBeVisible();
  await expect(game.card).toBeHidden();
  const state = await readGame(page);
  expect(state.turn).toBeNull();
  expect(state.activeTeamIndex).toBe(1);
  expect(state.playerIndices).toEqual([1, 0]);
  expect(state.turns[0].correctCardIds).toHaveLength(1);
  expect(state.turns[0].endedAt).toBe(state.turns[0].endsAt);
  expect(state.remainingCardIds).toHaveLength(49);
  await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect(page.getByRole('alert')).toBeHidden();
});
