import { test, expect } from '../fixtures/test';
import { LANGUAGE_KEY } from '../data/factories';

test('switches English to Spanish and persists the language after reload', async ({
  home,
  page,
}) => {
  await home.goto();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('combobox', { name: 'Language', exact: true }).click();
  await page.getByRole('option', { name: 'Español', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajustes de la aplicación');
  await expect(page).toHaveTitle('Ajustes · Party Cards');
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), LANGUAGE_KEY)).toBe(
    'es',
  );
  await page.reload();
  await expect(page.getByRole('combobox')).toHaveText('Español');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('link', { name: 'Volver al inicio', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Nueva partida', exact: true })).toBeVisible();
});
