import { test, expect } from '../fixtures/test';
import { createDeck, createGameState } from '../data/factories';
import { ANALYTICS_CONSENT_KEY } from '../../src/app/core/services/analytics-consent.service';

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
    await game.correct.scrollIntoViewIfNeeded();
    await expect(game.correct).toBeInViewport({ ratio: 1 });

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

test('keeps the active turn and scores readable after an orientation change', async ({
  page,
  game,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify('declined')),
    ANALYTICS_CONSENT_KEY,
  );
  await game.goto();
  await game.startTurn();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(game.timer).toHaveText('60s');
  await expect(game.timer).toBeInViewport({ ratio: 1 });
  await expect(game.card).toBeInViewport({ ratio: 1 });
  await page.locator('.score-details summary').click();
  const scores = page.getByRole('table');
  await expect(scores).toBeVisible();
  await expect(scores.getByRole('columnheader', { name: 'Total' })).toBeVisible();
  await expect(scores.getByRole('rowheader', { name: 'Team A' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(844);
});

test('keeps deck and language controls usable on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/decks');
  await expect(page.getByRole('heading', { name: 'Make it personal' })).toBeVisible();
  const buttons = page.getByRole('main').getByRole('button');
  expect(await buttons.count()).toBeGreaterThan(0);
  for (const button of await buttons.all()) {
    const size = await button.boundingBox();
    expect(size).not.toBeNull();
    expect(size!.height).toBeGreaterThanOrEqual(44);
    expect(size!.width).toBeGreaterThanOrEqual(24);
  }
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
  await page.goto('/settings');
  const language = page.getByRole('combobox', { name: 'Language' });
  const size = await language.boundingBox();
  expect(size).not.toBeNull();
  expect(size!.height).toBeGreaterThanOrEqual(24);
  expect(size!.width).toBeGreaterThanOrEqual(24);
  await language.click();
  await expect(page.getByRole('option', { name: 'Español' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
});
