import { test, expect } from '../fixtures/test';
import { readGame } from '../utils/storage';
import { createGameState } from '../data/factories';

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
      await game.nextRound();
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

test.describe('final score outcomes', () => {
  test.use({ savedGame: createGameState({ round: 3 }) });

  test('selects the second team when it has the highest total', async ({ game, results, page }) => {
    await game.goto();
    await game.startTurn();
    await game.endTurn();
    await game.startTurn();
    await game.guessCards(50);
    await expect(page.getByRole('heading', { name: 'Team B wins!', exact: true })).toBeVisible();
    await results.expectScore('Team A', [50, 0, 0], 50);
    await results.expectScore('Team B', [0, 50, 50], 100);
  });

  test('shows a tie when both teams finish with equal totals', async ({ game, results, page }) => {
    await game.goto();
    await game.startTurn();
    await game.guessCards(25);
    await game.endTurn();
    await game.startTurn();
    await game.guessCards(25);
    await expect(page.getByRole('heading', { name: "It's a tie!", exact: true })).toBeVisible();
    await results.expectScore('Team A', [50, 0, 25], 75);
    await results.expectScore('Team B', [0, 50, 25], 75);
  });
});
