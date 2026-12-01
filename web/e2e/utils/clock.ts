import type { Page } from '@playwright/test';

export async function setGameTime(page: Page, time: number) {
  await page.clock.setFixedTime(time);
  // Execute the game's 100ms timer poll while keeping Date.now fixed across reloads.
  await page.clock.runFor(100);
}
