import { test, expect } from '../fixtures/test';
import { createDeck, createGameState } from '../data/factories';

test.use({
  savedGame: createGameState({
    deck: createDeck(50, { cardNamePrefix: 'An unusually long character name' }),
  }),
  reducedMotion: 'reduce',
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
]) {
  test(`keeps gameplay controls and countdown usable at ${viewport.width}x${viewport.height}`, async ({
    page,
    game,
  }) => {
    await page.setViewportSize(viewport);
    await game.goto();
    await game.confirmTurn();

    await expect(game.countdown).toBeInViewport({ ratio: 1 });
    await expect(game.countdown.getByText('3', { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(game.countdown.getByText('The timer has not started yet.')).toBeInViewport({
      ratio: 1,
    });

    await page.clock.runFor(3000);
    await expect(game.countdown.getByText('GO!', { exact: true })).toBeInViewport({ ratio: 1 });
    await page.clock.runFor(300);
    await expect(game.countdown).toBeHidden();
    await expect(game.timer).toHaveText('60s');
    await game.correct.scrollIntoViewIfNeeded();
    await expect(game.correct).toBeInViewport({ ratio: 1 });
    await expect(game.timer).toBeInViewport({ ratio: 1 });
    await expect(game.card).toBeInViewport({ ratio: 1 });
    const cardClearance = () =>
      game.card.evaluate((card) => {
        const timer = document.querySelector('app-turn-timer');
        if (!timer) throw new Error('Turn timer is missing.');
        return card.getBoundingClientRect().top - timer.getBoundingClientRect().bottom;
      });
    await expect.poll(cardClearance).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await game.correct.focus();
    await game.card.focus();
    await expect.poll(cardClearance).toBeGreaterThanOrEqual(0);

    const summary = page.locator('.score-details summary');
    const size = await summary.boundingBox();
    expect(size).not.toBeNull();
    expect(size!.height).toBeGreaterThanOrEqual(44);
    for (const action of [game.pass, game.correct]) {
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    }
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.score-details')).toHaveAttribute('open', '');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(viewport.width);
  });
}
