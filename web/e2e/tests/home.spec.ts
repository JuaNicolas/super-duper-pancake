import { test, expect } from '../fixtures/test';

test('loads the home screen and opens the rules', async ({ home, page }) => {
  await home.goto();
  await expect(page).toHaveTitle('Party Cards');
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await home.openRules();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.getByRole('heading', { name: 'The basics' })).toBeVisible();
});

test('keeps landing navigation and start accessible by keyboard and touch', async ({
  home,
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await home.goto();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const start = page.getByRole('button', { name: 'Start new game' });
  for (const control of [...(await navigation.getByRole('link').all()), start]) {
    const size = await control.boundingBox();
    expect(size).not.toBeNull();
    expect(size!.height).toBeGreaterThanOrEqual(44);
    expect(size!.width).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  for (const link of await navigation.getByRole('link').all()) {
    await link.focus();
    await expect(link).toBeFocused();
  }
  await start.focus();
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/team-setup$/);
});
