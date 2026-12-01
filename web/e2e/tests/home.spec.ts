import { test, expect } from '../fixtures/test';

test('loads the home screen and opens the rules', async ({ home, page }) => {
  await home.goto();
  await expect(page).toHaveTitle('Party Cards');
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await home.openRules();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.getByRole('heading', { name: 'The basics' })).toBeVisible();
});

test('opens game setup from home', async ({ home, page }) => {
  await home.goto();
  await home.startNewGame();
  await expect(page.getByRole('heading', { name: 'Bring your people' })).toBeVisible();
});
