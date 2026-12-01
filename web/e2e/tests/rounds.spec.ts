import { test, expect } from '../fixtures/test';
import { createGameState } from '../data/factories';
import { readGame } from '../utils/storage';

for (const round of [1, 2] as const) {
  test.describe(`round ${round} completion`, () => {
    test.use({ savedGame: createGameState({ round, remaining: 1 }) });

    test('completes the round and restores the same deck for the next round', async ({
      game,
      page,
    }) => {
      await game.goto();
      const before = await readGame(page);
      await game.startTurn();
      await game.correct.click();
      await expect(page).toHaveURL(/\/round-summary$/);
      await expect(page.getByRole('heading', { name: `Round ${round} complete!` })).toBeVisible();
      await expect(
        page.getByRole('region', { name: 'Completed round scores and guessed cards' }),
      ).toContainText('49 points');
      expect((await readGame(page)).remainingCardIds).toEqual([]);
      await game.nextRound();
      const after = await readGame(page);
      expect(after.round).toBe(round + 1);
      expect(after.deck).toEqual(before.deck);
      expect([...after.remainingCardIds].sort()).toEqual(before.deck.map((card) => card.id).sort());
      expect(after.turn).toBeNull();
      await expect(
        page.getByText(
          round === 1
            ? 'Only one word per card. Passing is allowed.'
            : 'Mime only. No speaking. Passing is allowed.',
          { exact: true },
        ),
      ).toBeVisible();
    });
  });
}

for (const round of [2, 3] as const) {
  test.describe(`round ${round} rules`, () => {
    test.use({ savedGame: createGameState({ round }) });

    test('allows passing without awarding a point or removing the card', async ({ game, page }) => {
      await game.goto();
      await expect(
        page.getByText(
          round === 2
            ? 'Only one word per card. Passing is allowed.'
            : 'Mime only. No speaking. Passing is allowed.',
          { exact: true },
        ),
      ).toBeVisible();
      await game.startTurn();
      const before = await readGame(page);
      await expect(game.pass).toBeEnabled();
      await game.pass.click();
      const after = await readGame(page);
      expect(after.turn?.passedCardIds).toEqual([before.currentCardId]);
      expect(after.turn?.correctCardIds).toEqual([]);
      expect(after.remainingCardIds).toHaveLength(50);
      expect(after.remainingCardIds.at(-1)).toBe(before.currentCardId);
      expect(after.currentCardId).not.toBe(before.currentCardId);
    });
  });
}
