import { test, expect } from '../fixtures/test';
import { readGame } from '../utils/storage';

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
