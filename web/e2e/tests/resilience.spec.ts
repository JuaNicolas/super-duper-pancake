import { test, expect } from '../fixtures/test';
import { createGameState, GAME_KEY, TEST_TIME } from '../data/factories';
import { readGame } from '../utils/storage';
import { setGameTime } from '../utils/clock';
import { GamePage } from '../pages/game.page';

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
    await expect(page.getByRole('alert')).toContainText("Time's up!");
    await expect(game.card).toBeHidden();
    await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await expect(page.getByRole('alert')).toBeHidden();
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

  test('waits for the playing tab to close and resumes its latest state', async ({
    game,
    page,
    context,
  }) => {
    await game.goto();
    await game.startTurn();
    const active = await readGame(page);
    const second = await context.newPage();
    await second.clock.install({ time: new Date(active.turn!.startedAt + 1000) });
    await second.goto('/gameplay');
    await expect(second.getByRole('status')).toContainText('Waiting for the other game tab');
    await expect(second.getByRole('button', { name: 'Correct +1' })).toHaveCount(0);

    await game.correct.click();
    await game.correct.click();
    const latest = await readGame(page);
    await page.close();

    const resumed = new GamePage(second);
    await expect(resumed.card).toBeVisible();
    expect(await readGame(second)).toEqual(latest);
    await resumed.correct.click();
    expect((await readGame(second)).turn!.correctCardIds).toHaveLength(3);
  });

  test('reacquires the game after navigating away and back', async ({ game, page, context }) => {
    await game.goto();
    await game.startTurn();
    const active = await readGame(page);
    const second = await context.newPage();
    await second.clock.install({ time: new Date(active.turn!.startedAt + 1000) });
    await second.goto('/gameplay');
    await expect(second.getByRole('status')).toContainText('Waiting for the other game tab');

    await page.goto('about:blank');
    const resumed = new GamePage(second);
    await expect(resumed.card).toBeVisible();
    await resumed.correct.click();
    const latest = await readGame(second);
    await page.goBack();
    await expect(page.getByRole('status')).toContainText('Waiting for the other game tab');
    await second.close();
    await expect(game.card).toBeVisible();
    expect(await readGame(page)).toEqual(latest);
  });

  test('restarts the timer after a backward clock change without losing turn progress', async ({
    game,
    page,
  }) => {
    await game.goto();
    await game.startTurn();
    await game.correct.click();
    const before = await readGame(page);
    await page.goto('about:blank');
    await page.clock.setSystemTime(new Date(before.turn!.startedAt - 1000));
    await page.goto('/gameplay');
    await expect(
      page.getByRole('status').filter({ hasText: 'clock moved backward' }),
    ).toBeVisible();
    await expect(game.timer).toHaveText('60s');
    const after = await readGame(page);
    expect(after.turn!.correctCardIds).toEqual(before.turn!.correctCardIds);
    expect(after.remainingCardIds).toEqual(before.remainingCardIds);
    expect(after.turn!.endsAt - after.turn!.startedAt).toBe(60_000);
    await page
      .getByRole('status')
      .filter({ hasText: 'clock moved backward' })
      .getByRole('button', { name: 'Dismiss' })
      .click();
    await expect(page.getByText('The device clock moved backward.')).toHaveCount(0);
    await page.reload();
    expect(await readGame(page)).toEqual(after);
  });

  test('warns when browser storage refuses a game update', async ({ game, page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Storage full', 'QuotaExceededError');
      };
    });

    await game.goto();
    const saved = await readGame(page);
    await game.startTurn();
    await game.correct.click();
    await expect(page.getByRole('alert')).toContainText('Recent changes may not survive');
    expect(await readGame(page)).toEqual(saved);
  });

  test('blocks play when safe cross-tab coordination is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
    });
    await page.goto('/');
    await expect(page.getByRole('status')).toContainText('cannot safely coordinate game tabs');
    await expect(page.getByRole('button', { name: 'Start new game' })).toHaveCount(0);
  });

  test('reloads during preparation back to handoff without starting a turn', async ({
    game,
    page,
  }) => {
    await game.goto();
    const before = await readGame(page);
    await game.confirmTurn();
    await page.reload();
    await expect(game.handoff).toBeVisible();
    await expect(game.countdown).toBeHidden();
    await expect(game.card).toBeHidden();
    await page.clock.runFor(3500);
    expect(await readGame(page)).toEqual(before);
    await expect(game.timer).toBeHidden();
  });

  test('preserves a saved game when replacement is cancelled and replaces it only after confirmation', async ({
    home,
    page,
  }) => {
    await home.goto();
    const before = await readGame(page);
    page.once('dialog', async (dialog) => {
      expect(dialog.type()).toBe('confirm');
      await dialog.dismiss();
    });
    await page.getByRole('button', { name: 'Start new game', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(await readGame(page)).toEqual(before);
    await page.reload();
    await expect(page.getByRole('link', { name: 'Resume saved game', exact: true })).toBeVisible();
    expect(await readGame(page)).toEqual(before);
    page.once('dialog', async (dialog) => dialog.accept());
    await home.startNewGame();
    const replaced = await readGame(page);
    expect(replaced.phase).toBe('setup');
    expect(replaced.deck).toEqual([]);
    expect(replaced.turns).toEqual([]);
  });
});

test.describe('turn expired while the page was closed', () => {
  const saved = createGameState({ round: 2, remaining: 49 });
  const team = saved.teams[saved.activeTeamIndex];
  saved.turn = {
    id: 'expired-active-turn',
    teamId: team.id,
    playerId: team.players[saved.playerIndices[saved.activeTeamIndex]].id,
    round: saved.round,
    correctCardIds: [],
    passedCardIds: [],
    startedAt: TEST_TIME - 60_000,
    endsAt: TEST_TIME,
  };
  saved.currentCardId = saved.remainingCardIds[0];
  test.use({ savedGame: saved });

  test('closes the restored turn once without revealing or scoring the unsolved card', async ({
    game,
    page,
  }) => {
    await game.goto();
    await expect(page.getByRole('alert')).toContainText("Time's up!");
    await expect(game.card).toBeHidden();
    const closed = await readGame(page);
    expect(closed.turn).toBeNull();
    expect(closed.remainingCardIds).toEqual(saved.remainingCardIds);
    expect(closed.turns.at(-1)).toEqual({
      ...saved.turn,
      missedCardIds: [],
      endedAt: saved.turn!.endsAt,
    });
    await page.reload();
    await expect(game.handoff).toBeVisible();
    expect(await readGame(page)).toEqual(closed);
  });
});

test.describe('invalid saved games', () => {
  const inconsistent = createGameState();
  inconsistent.remainingCardIds.push(inconsistent.remainingCardIds[0]);
  test.use({ savedGame: inconsistent });

  test('preserves inconsistent storage and guards gameplay', async ({ page }) => {
    await page.goto('/gameplay');
    await expect(page).toHaveURL(/\/team-setup$/);
    await expect(page.getByRole('heading', { name: 'Bring your people' })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Resume saved game', exact: true })).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText('saved game could not be recovered');
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), GAME_KEY)).toEqual(
      inconsistent,
    );
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: 'Start new game' }).click();
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), GAME_KEY)).toEqual(
      inconsistent,
    );
  });
});
