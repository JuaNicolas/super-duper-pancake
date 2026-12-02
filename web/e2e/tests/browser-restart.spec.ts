import { test, expect } from '../fixtures/test';
import { createDeck, TEST_TIME } from '../data/factories';
import { DecksPage } from '../pages/decks.page';
import { GamePage } from '../pages/game.page';
import { HomePage } from '../pages/home.page';
import { TeamSetupPage } from '../pages/team-setup.page';
import { readGame } from '../utils/storage';
import type { GameState } from '../../src/app/core/models/game.models';

test('recovers the turn, scores, custom deck and language after a browser restart', async ({
  playwright,
  browserName,
  baseURL,
}, testInfo) => {
  test.slow();
  if (!baseURL) throw new Error('E2E fixtures require a baseURL.');
  const profile = testInfo.outputPath('restart-profile');
  const browserType = playwright[browserName];
  const first = await browserType.launchPersistentContext(profile, { locale: 'en-US', baseURL });
  let saved: GameState | undefined;
  const deck = createDeck(50, { name: 'Restart cast' });
  try {
    const page = first.pages()[0] ?? (await first.newPage());
    await page.clock.install({ time: new Date(TEST_TIME) });
    const decks = new DecksPage(page);
    const home = new HomePage(page);
    const teams = new TeamSetupPage(page);
    const game = new GamePage(page);
    await page.goto(`${baseURL}/decks`);
    await decks.create(deck);
    await home.goto();
    await home.startNewGame();
    await teams.createTeams();
    await teams.startGame(deck.name);
    await game.startTurn();
    await game.correct.click();
    saved = await readGame(page);
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByRole('combobox', { name: 'Language' }).click();
    await page.getByRole('option', { name: 'Español' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  } finally {
    await first.close();
  }

  if (!saved?.turn) throw new Error('Expected an active turn before restarting the browser.');
  const second = await browserType.launchPersistentContext(profile, { locale: 'en-US', baseURL });
  try {
    const page = second.pages()[0] ?? (await second.newPage());
    await page.clock.install({ time: new Date(saved.turn.startedAt + 1000) });
    await page.goto(baseURL);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await page.getByRole('link', { name: 'Continuar partida guardada' }).click();
    await expect(page.getByRole('button', { name: 'Acierto +1' })).toBeVisible();
    expect(await readGame(page)).toEqual(saved);
    await page.getByText('Mostrar puntuaciones', { exact: true }).click();
    const row = page.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Comets', exact: true }),
    });
    await expect(row.getByRole('cell')).toHaveText(['1', '0', '0', '1']);
    await page.getByRole('link', { name: 'Mazos', exact: true }).click();
    await expect(page.getByRole('heading', { name: deck.name })).toBeVisible();
  } finally {
    await second.close();
  }
});
