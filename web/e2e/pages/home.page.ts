import { expect, type Page } from '@playwright/test';

export class HomePage {
  constructor(readonly page: Page) {}

  async goto() {
    await this.page.goto('/');
    await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(
      'One deck.Three ways to play.',
    );
  }

  async startNewGame() {
    await this.page.getByRole('button', { name: 'Start new game', exact: true }).click();
    await expect(this.page).toHaveURL(/\/team-setup$/);
  }

  async openRules() {
    await this.page.getByRole('link', { name: 'How to play', exact: true }).click();
    await expect(
      this.page.getByRole('heading', { name: 'Small rules. Big laughs.' }),
    ).toBeVisible();
  }
}
