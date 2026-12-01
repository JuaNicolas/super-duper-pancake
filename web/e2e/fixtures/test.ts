import { test as base, expect } from '@playwright/test';
import type { Deck, GameState } from '../../src/app/core/models/game.models';
import { DECKS_KEY, GAME_KEY, LANGUAGE_KEY, TEST_TIME } from '../data/factories';
import { DecksPage } from '../pages/decks.page';
import { GamePage } from '../pages/game.page';
import { HomePage } from '../pages/home.page';
import { ResultsPage } from '../pages/results.page';
import { TeamSetupPage } from '../pages/team-setup.page';

interface Options {
  savedGame: GameState | null;
  savedDecks: Deck[];
}

interface Fixtures {
  home: HomePage;
  teams: TeamSetupPage;
  decks: DecksPage;
  game: GamePage;
  results: ResultsPage;
  gameClock: void;
}

export const test = base.extend<Options & Fixtures>({
  savedGame: [null, { option: true }],
  savedDecks: [[], { option: true }],
  storageState: async ({ baseURL, savedGame, savedDecks }, use) => {
    if (!baseURL) throw new Error('E2E fixtures require a baseURL.');
    const localStorage = [
      { name: LANGUAGE_KEY, value: JSON.stringify('en') },
      { name: DECKS_KEY, value: JSON.stringify(savedDecks) },
    ];
    if (savedGame) localStorage.push({ name: GAME_KEY, value: JSON.stringify(savedGame) });
    await use({ cookies: [], origins: [{ origin: new URL(baseURL).origin, localStorage }] });
  },
  gameClock: async ({ page }, use) => {
    await page.clock.install({ time: new Date(TEST_TIME) });
    await use();
  },
  home: async ({ page }, use) => use(new HomePage(page)),
  teams: async ({ page }, use) => use(new TeamSetupPage(page)),
  decks: async ({ page }, use) => use(new DecksPage(page)),
  game: async ({ page, gameClock }, use) => {
    void gameClock;
    await use(new GamePage(page));
  },
  results: async ({ page }, use) => use(new ResultsPage(page)),
});

export { expect };
