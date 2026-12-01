import type { Page } from '@playwright/test';
import type { GameState } from '../../src/app/core/models/game.models';
import { GAME_KEY } from '../data/factories';

export async function readGame(page: Page): Promise<GameState> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), GAME_KEY);
  if (!raw) throw new Error('Expected a persisted game.');
  return JSON.parse(raw) as GameState;
}
