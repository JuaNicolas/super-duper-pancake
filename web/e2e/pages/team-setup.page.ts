import { expect, type Page } from '@playwright/test';
import { createSetupData } from '../data/factories';

export class TeamSetupPage {
  constructor(readonly page: Page) {}

  get balance() {
    return this.page.getByRole('button', { name: 'Create / auto-balance teams' });
  }
  get chooseDeck() {
    return this.page.getByRole('button', { name: 'Choose a deck', exact: true });
  }

  async addPlayer(name: string) {
    await this.page.getByRole('textbox', { name: 'Player name', exact: true }).fill(name);
    await this.page.getByRole('button', { name: 'Add player', exact: true }).click();
  }

  async createTeams(data = createSetupData()) {
    for (const player of data.players) await this.addPlayer(player);
    for (const [index, name] of data.teamNames.entries()) {
      await this.page.getByRole('textbox', { name: `Team ${index + 1} name` }).fill(name);
    }
    await this.balance.click();
    for (const name of data.teamNames) {
      await expect(this.page.getByRole('heading', { name, exact: true })).toBeVisible();
    }
  }

  async startGame(deckName = 'Party classics') {
    await this.chooseDeck.click();
    await expect(this.page.getByRole('heading', { name: 'Pick your cast' })).toBeVisible();
    await this.page
      .locator('mat-card')
      .filter({ has: this.page.getByRole('heading', { name: deckName, exact: true }) })
      .getByRole('button', { name: `Play this deck: ${deckName}`, exact: true })
      .click();
    await expect(this.page).toHaveURL(/\/gameplay$/);
  }
}
