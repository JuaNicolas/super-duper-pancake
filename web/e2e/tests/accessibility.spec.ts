import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures/test';
import { createDeck, createGameState, DECKS_KEY } from '../data/factories';

async function expectNoViolations(page: Page) {
  const builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
  ]);
  const results = await builder.analyze();
  expect(
    results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

function contrast(first: string, second: string): number {
  const luminance = (color: string) => {
    const components = color.match(/\d+/g);
    if (!components || components.length < 3) throw new Error(`Unexpected color: ${color}`);
    const channels = components.slice(0, 3).map((value) => {
      const channel = Number(value) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (values[1] + 0.05) / (values[0] + 0.05);
}

test('audits public pages, the language menu and Spanish content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('link', { name: 'How to play' }).click();
  await expectNoViolations(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('combobox', { name: 'Language' }).click();
  await expect(page.getByRole('option', { name: 'Español' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('option', { name: 'Español' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('combobox', { name: 'Idioma' })).toBeVisible();
  await expect(page.locator('.cdk-overlay-pane')).toHaveCount(0);
  await expectNoViolations(page);
  await page.getByRole('link', { name: 'Mazos', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Personalizar una copia: Clásicos de fiesta' }),
  ).toBeVisible();
  await expectNoViolations(page);
  await page.goto('/team-setup');
  await expectNoViolations(page);
});

test('moves keyboard focus to the new page when navigating', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  const rules = page.getByRole('link', { name: 'How to play' });
  await rules.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Small rules. Big laughs.' })).toBeFocused();
});

test('operates the language selector by keyboard and restores focus', async ({ page }) => {
  await page.goto('/settings');
  const language = page.getByRole('combobox', { name: 'Language' });
  await language.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Español' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(language).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('combobox', { name: 'Idioma' })).toBeFocused();
});

test.describe('game completion focus', () => {
  test.use({ savedGame: createGameState({ round: 3, remaining: 1 }) });

  test('moves focus to the winner after the final card', async ({ page, game }) => {
    await game.goto();
    await game.startTurn();
    await game.correct.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page).toHaveURL(/\/final-results$/);
  });
});

test('preserves focus and announces changes when managing players', async ({ page, teams }) => {
  await page.goto('/team-setup');
  for (const name of ['Alex', 'Blair', 'Casey', 'Drew']) await teams.addPlayer(name);
  await page.getByRole('button', { name: 'Create / auto-balance teams' }).click();
  const move = page.getByRole('button', { name: 'Switch team: Move Alex to the next team' });
  await move.focus();
  await page.keyboard.press('Enter');
  await expect(move).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Alex moved to');
  const remove = page.getByRole('button', { name: 'Remove Alex' });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Player name' })).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Alex removed');
});

test.describe('multiple decks', () => {
  const selection = createGameState();
  selection.phase = 'deck-selection';
  selection.deck = [];
  selection.remainingCardIds = [];
  test.use({
    savedGame: selection,
    savedDecks: [
      [
        createDeck(50, { id: 'alpha', name: 'Alpha cast' }),
        createDeck(50, { id: 'beta', name: 'Beta cast' }),
      ],
      { scope: 'test' },
    ],
  });

  test('names each deck action and audits deck selection', async ({ page }) => {
    await page.goto('/decks');
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'alpha' }),
        expect.objectContaining({ id: 'beta' }),
      ]),
    );
    await expect(page.getByRole('button', { name: 'Edit: Alpha cast', exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Delete: Beta cast', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('textbox', { name: 'Deck JSON', exact: true })
      .fill(JSON.stringify(createDeck(2, { id: 'alpha', name: 'Imported cast' })));
    await page.getByRole('button', { name: 'Import JSON' }).click();
    const choices = page.getByRole('region', { name: 'Deck ID already exists' });
    await expect(choices).toContainText('Alpha cast');
    await expectNoViolations(page);
    await choices.getByRole('button', { name: 'Cancel import' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Import JSON' })).toBeFocused();
    await page.goto('/deck-selection');
    await expect(
      page.getByRole('button', { name: 'Play this deck: Alpha cast', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Play this deck: Beta cast', exact: true }),
    ).toBeVisible();
    await expectNoViolations(page);
    await page.goto('/decks');
    await page.getByRole('button', { name: 'Delete: Beta cast' }).focus();
    page.once('dialog', (dialog) => dialog.accept());
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Make it personal' })).toBeFocused();
    await expect(page.getByRole('status')).toContainText('Deck deleted.');
  });
});

test.describe('active game accessibility', () => {
  test.use({ savedGame: createGameState({ round: 2 }), reducedMotion: 'reduce' });

  test('audits handoff, countdown and active play and keeps guessing keyboard accessible', async ({
    page,
    game,
  }) => {
    await game.goto();
    await expect(game.handoff).toBeFocused();
    await expectNoViolations(page);
    await page.getByRole('button', { name: 'Start Turn' }).focus();
    await page.keyboard.press('Enter');
    const dialog = game.countdown;
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toHaveAccessibleDescription('The timer has not started yet.');
    await expect(page.getByRole('banner')).toHaveAttribute('inert', '');
    await expect(page.locator('footer')).toHaveAttribute('inert', '');
    await expect(page.locator('.skip-link')).toHaveAttribute('inert', '');
    const countdownValue = dialog.locator('[aria-live]');
    await expect(countdownValue).toBeFocused();
    const focusColors = await countdownValue.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        outline: style.outlineColor,
        outlineStyle: style.outlineStyle,
        background: getComputedStyle(element.closest('[role="dialog"]')!).backgroundColor,
      };
    });
    expect(focusColors.outlineStyle).not.toBe('none');
    expect(contrast(focusColors.outline, focusColors.background)).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Tab');
    await expect(countdownValue).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(countdownValue).toBeFocused();
    await expectNoViolations(page);
    await page.clock.runFor(3300);
    await expect(dialog).toBeHidden();
    await expect(game.card).toBeVisible();
    await expect(page.getByRole('banner')).not.toHaveAttribute('inert', '');
    await expect(game.card).toBeFocused();
    await expect(game.card).toHaveAttribute('aria-live', 'polite');
    await expect(game.card).toHaveAttribute('aria-atomic', 'true');
    await expectNoViolations(page);
    const first = await game.card.textContent();
    await game.correct.focus();
    await page.keyboard.press('Enter');
    await expect(game.correct).toBeFocused();
    await expect(game.card).not.toHaveText(first!);
    await page.keyboard.press('Enter');
    await expect(game.correct).toBeFocused();
    await expect(page.getByRole('status')).toContainText('48 / 50 cards remaining');
  });

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    test(`keeps countdown and controls usable with enlarged text at ${viewport.width}x${viewport.height}`, async ({
      page,
      game,
    }) => {
      await page.setViewportSize(viewport);
      await game.goto();
      const originalSize = await game.handoff.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      );
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      await expect
        .poll(() =>
          game.handoff.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
        )
        .toBeGreaterThanOrEqual(originalSize * 2);
      await game.confirmTurn();
      await expect(game.countdown.locator('[aria-live]')).toBeInViewport({ ratio: 1 });
      await expect(game.countdown.getByText('The timer has not started yet.')).toBeInViewport({
        ratio: 1,
      });
      await game.finishCountdown();
      await game.correct.scrollIntoViewIfNeeded();
      await expect(game.correct).toBeInViewport({ ratio: 1 });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);
    });
  }

  test('keeps countdown focus and gameplay controls visible in forced colors', async ({
    page,
    game,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Forced colors emulation is validated in Chromium.');
    await page.emulateMedia({ forcedColors: 'active' });
    expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    await game.goto();
    await page.getByRole('button', { name: 'Start Turn' }).focus();
    await page.keyboard.press('Enter');
    await expect(game.countdown).toBeVisible();
    const countdownValue = game.countdown.locator('[aria-live]');
    await expect(countdownValue).toBeFocused();
    const focusColors = await countdownValue.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        outline: style.outlineColor,
        outlineStyle: style.outlineStyle,
        background: getComputedStyle(element.closest('[role="dialog"]')!).backgroundColor,
      };
    });
    expect(focusColors.outlineStyle).not.toBe('none');
    expect(contrast(focusColors.outline, focusColors.background)).toBeGreaterThanOrEqual(3);
    await game.finishCountdown();
    await expect(game.timer).toBeVisible();
    await game.correct.focus();
    await expect(game.correct).toBeFocused();
    expect(
      await game.correct.evaluate((element) => getComputedStyle(element).outlineStyle),
    ).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toContainText('49 / 50 cards remaining');
  });

  test('disables countdown and card motion when reduced motion is requested', async ({
    page,
    game,
  }) => {
    await game.goto();
    await game.confirmTurn();
    await expect
      .poll(() =>
        game.countdown
          .locator('.countdown-number')
          .evaluate((element) => getComputedStyle(element).animationName),
      )
      .toBe('none');
    await game.finishCountdown();
    const card = page.locator('.swipe-card');
    await card.evaluate((element) => element.classList.add('snap-back'));
    const duration = await card.evaluate((element) => {
      const style = getComputedStyle(element);
      return Number.parseFloat(style.transitionDuration);
    });
    expect(duration).toBeLessThanOrEqual(0.00001);
  });
});

test.describe('round summary accessibility', () => {
  test.use({ savedGame: createGameState({ remaining: 0 }) });

  test('audits summary and supports keyboard disclosure', async ({ page }) => {
    await page.goto('/round-summary');
    await expect(page.getByRole('heading', { name: 'Round 1 complete!' })).toBeFocused();
    await expectNoViolations(page);
    const summary = page.getByText('Cards guessed: 50', { exact: true });
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('list', { name: 'Cards guessed by Team A' })).toBeVisible();
    await expectNoViolations(page);
  });
});

test.describe('final results accessibility', () => {
  test.use({ savedGame: createGameState({ round: 3, remaining: 0 }) });

  test('audits the final score and winner', async ({ page }) => {
    await page.goto('/final-results');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });
});
