import { test, expect } from '../fixtures/test';
import { readGame } from '../utils/storage';
import { createGameState, GAME_KEY, TEST_TIME } from '../data/factories';

test('plays all three rounds through the UI, determines the winner and starts afresh', async ({
  home,
  teams,
  game,
  results,
  page,
}) => {
  test.slow();
  await home.goto();
  await home.startNewGame();
  await teams.createTeams();
  await teams.startGame();
  for (const round of [1, 2, 3]) {
    await game.startTurn();
    await game.guessCards(50);
    if (round < 3) {
      await expect(page.getByRole('heading', { name: `Round ${round} complete!` })).toBeVisible();
      const completedRound = await readGame(page);
      await page.reload();
      await expect(page.getByRole('heading', { name: `Round ${round} complete!` })).toBeVisible();
      expect(await readGame(page)).toEqual(completedRound);
      await game.nextRound();
      const nextRound = await readGame(page);
      await page.reload();
      await expect(game.handoff).toBeVisible();
      expect(await readGame(page)).toEqual(nextRound);
    }
  }
  await expect(page).toHaveURL(/\/final-results$/);
  await expect(page.getByRole('heading', { name: 'Comets wins!', exact: true })).toBeVisible();
  await results.expectScore('Comets', [50, 0, 50], 100);
  await results.expectScore('Meteors', [0, 50, 0], 50);
  await expect(page.getByText("That's a wrap · 150 points awarded", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Comets wins!', exact: true })).toBeVisible();
  await results.playAgain();
  const state = await readGame(page);
  expect(state.phase).toBe('setup');
  expect(state.teams).toEqual([]);
  expect(state.deck).toEqual([]);
  expect(state.turns).toEqual([]);
  expect(state.round).toBe(1);
});

test.describe('set-aside cards', () => {
  test.use({ savedGame: createGameState({ round: 2, remaining: 3 }) });

  test('keeps passes and wrong guesses out of the turn across refreshes', async ({
    game,
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await game.goto();
    await expect(page.getByText(/one guess per card/i)).toBeVisible();
    await game.startTurn();
    const first = (await readGame(page)).currentCardId;
    await game.pass.click();
    const second = (await readGame(page)).currentCardId;
    expect((await game.missed.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await game.missed.click();
    const active = await readGame(page);
    expect(active.turn!.passedCardIds).toEqual([first]);
    expect(active.turn!.missedCardIds).toEqual([second]);
    expect(active.currentCardId).not.toBe(first);
    expect(active.currentCardId).not.toBe(second);
    await page.reload();
    expect(await readGame(page)).toEqual(active);
    await game.correct.click();
    await expect(game.handoff).toBeVisible();
    const closed = await readGame(page);
    expect(closed.turn).toBeNull();
    expect(closed.remainingCardIds).toEqual(expect.arrayContaining([first, second]));
    expect(closed.remainingCardIds).toHaveLength(2);
    expect(closed.turns.at(-1)!.correctCardIds).toHaveLength(1);
    expect(closed.activeTeamIndex).not.toBe(active.activeTeamIndex);
    await page.reload();
    await game.startTurn();
    expect([first, second]).toContain((await readGame(page)).currentCardId);
  });
});

test.describe('single remaining card', () => {
  test.use({ savedGame: createGameState({ round: 3, remaining: 1 }) });

  test('passing ends the turn and the next team can finish the game', async ({ game, page }) => {
    await game.goto();
    await game.startTurn();
    const before = await readGame(page);
    const card = before.currentCardId;
    await game.pass.click();
    await expect(game.handoff).toBeVisible();
    const closed = await readGame(page);
    expect(closed.remainingCardIds).toEqual([card]);
    expect(closed.turns.at(-1)!.passedCardIds).toEqual([card]);
    expect(closed.activeTeamIndex).not.toBe(before.activeTeamIndex);
    await page.reload();
    await game.startTurn();
    expect((await readGame(page)).currentCardId).toBe(card);
    await game.correct.click();
    await expect(page).toHaveURL(/\/final-results$/);
    const finished = await readGame(page);
    expect(finished.phase).toBe('finished');
    expect(finished.turns.at(-1)!.correctCardIds).toEqual([card]);
    await page.reload();
    expect(await readGame(page)).toEqual(finished);
  });
});

test.describe('legacy active turn migration', () => {
  const saved = createGameState({ round: 2, remaining: 2 });
  const team = saved.teams[saved.activeTeamIndex];
  saved.currentCardId = saved.remainingCardIds[0];
  saved.turn = {
    id: 'legacy-turn',
    teamId: team.id,
    playerId: team.players[saved.playerIndices[saved.activeTeamIndex]].id,
    round: 2,
    correctCardIds: [],
    passedCardIds: [saved.currentCardId],
    startedAt: TEST_TIME,
    endsAt: TEST_TIME + 60_000,
  };
  test.use({ savedGame: saved });

  test('keeps the original deadline and excludes previously passed cards', async ({
    game,
    page,
  }) => {
    await page.goto('/gameplay');
    await expect(game.card).toBeVisible();
    const migrated = await readGame(page);
    expect(migrated.currentCardId).toBe(saved.remainingCardIds[1]);
    expect(migrated.turn!.passedCardIds).toEqual(saved.turn!.passedCardIds);
    expect(migrated.turn!.missedCardIds).toEqual([]);
    expect(migrated.turn!.endsAt).toBe(saved.turn!.endsAt);
    await page.reload();
    expect(await readGame(page)).toEqual(migrated);
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), GAME_KEY)).toEqual(
      migrated,
    );
    await game.correct.click();
    await expect(game.handoff).toBeVisible();
    expect((await readGame(page)).remainingCardIds).toEqual([saved.currentCardId]);
  });
});
