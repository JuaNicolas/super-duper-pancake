import { expect, type Page } from '@playwright/test';
import type { Deck } from '../../src/app/core/models/game.models';

export class DecksPage {
  constructor(readonly page: Page) {}

  get name() {
    return this.page.getByRole('textbox', { name: 'Deck name', exact: true });
  }
  get characters() {
    return this.page.getByRole('textbox', { name: 'Characters, one per line' });
  }
  get json() {
    return this.page.getByRole('textbox', { name: 'Deck JSON', exact: true });
  }

  panel(name: string) {
    return this.page.locator('div.panel').filter({
      has: this.page.getByRole('heading', { name, exact: true }),
    });
  }

  async goto() {
    await this.page.goto('/decks');
    await expect(this.page.getByRole('heading', { name: 'Make it personal' })).toBeVisible();
  }

  async create(deck: Deck) {
    await this.name.fill(deck.name);
    await this.characters.fill(deck.cards.map((card) => card.name).join('\n'));
    await this.save();
  }

  async save() {
    await this.page.getByRole('button', { name: 'Save deck', exact: true }).click();
    await expect(this.page.getByRole('status')).toHaveText('Deck saved.');
  }

  async importJson(deck: Deck) {
    await this.json.fill(JSON.stringify(deck));
    await this.page.getByRole('button', { name: 'Import JSON', exact: true }).click();
    await expect(this.page.getByRole('status')).toHaveText('Deck imported.');
  }
}
