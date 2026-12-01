import { test, expect } from '../fixtures/test';
import { createGameState, GAME_KEY } from '../data/factories';
import { readGame } from '../utils/storage';
import { setGameTime } from '../utils/clock';

test.describe('saved games', () => {
  test.use({ savedGame: createGameState({ round: 2 }) });

  test('recovers the active card, scores, order and original deadline on refresh', async ({
    game,
    page,
  }) => {
    await game.goto();
    await game.startTurn();
    await game.correct.click();
    await game.pass.click();
    const active = await readGame(page);
    const deadline = active.turn!.endsAt;
    await setGameTime(page, deadline - 48_000);
    await expect(game.timer).toHaveText('48s');
    const before = await readGame(page);
    const card = await game.card.textContent();
    await page.reload();
    await expect(game.card).toHaveText(card!);
    await expect(game.timer).toHaveText('48s');
    expect(await readGame(page)).toEqual(before);
    await setGameTime(page, deadline);
    await expect(game.handoff).toBeVisible();
    await page.reload();
    const after = await readGame(page);
    expect(after.turn).toBeNull();
    expect(after.turns.at(-1)?.id).toBe(before.turn?.id);
    expect(after.turns.at(-1)?.correctCardIds).toEqual(before.turn?.correctCardIds);
    expect(after.remainingCardIds).toEqual(before.remainingCardIds);
    expect(new Set(after.remainingCardIds).size).toBe(after.remainingCardIds.length);
  });

  test('resumes a saved game from home without resetting progress', async ({
    game,
    home,
    page,
  }) => {
    await game.goto();
    await game.startTurn();
    await game.correct.click();
    await game.endTurn();
    const saved = await readGame(page);
    await home.goto();
    await page.getByRole('link', { name: 'Resume saved game', exact: true }).click();
    await expect(game.handoff).toBeVisible();
    expect(await readGame(page)).toEqual(saved);
  });
});

test.describe('invalid saved games', () => {
  const inconsistent = createGameState();
  inconsistent.remainingCardIds.push(inconsistent.remainingCardIds[0]);
  test.use({ savedGame: inconsistent });

  test('rejects inconsistent storage and guards gameplay', async ({ page }) => {
    await page.goto('/gameplay');
    await expect(page).toHaveURL(/\/team-setup$/);
    await expect(page.getByRole('heading', { name: 'Bring your people' })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Resume saved game', exact: true })).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
  });
});
