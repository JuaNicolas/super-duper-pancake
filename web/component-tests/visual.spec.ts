import { expect, test } from '@playwright/test';

const stories = [
  'shared-buttons--disabled',
  'shared-scoreboard--default',
  'shared-scoreboard--empty',
  'shared-language-selector--default',
  'setup-team-selector--default',
  'setup-player-form-controls--empty',
  'setup-player-form-controls--error',
  'decks-editor-form-controls--error',
  'gameplay-timer--default',
  'gameplay-timer--expired',
  'gameplay-card--default',
  'gameplay-card--hidden',
  'gameplay-turn-confirmation--disabled',
  'gameplay-countdown-dialog--go',
  'results-round-summary--no-guesses-for-second-team',
  'results-final-results--default',
  'results-final-results--tie',
];

for (const id of stories) {
  test(id, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    await expect(page.locator('#storybook-root')).not.toBeEmpty();
    await expect(page.locator('#storybook-root main')).toBeVisible();
    await expect(page.locator('#storybook-root main')).toContainText(/\S/);
    await expect(page.locator('.sb-errordisplay')).toBeHidden();
    await page.evaluate(() => document.fonts.ready);
    // Error stories populate their real validation state through a play function.
    if (id.endsWith('--error')) await expect(page.getByRole('alert')).toBeVisible();
    if (id === 'results-final-results--tie') {
      await expect(page.getByRole('heading', { name: "It's a tie!" })).toBeVisible();
    }
    expect(errors).toEqual([]);
    await expect(page).toHaveScreenshot(`${id}.png`, { fullPage: true, animations: 'disabled' });
  });
}
