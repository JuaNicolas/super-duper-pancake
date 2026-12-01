import { expect, type Page } from '@playwright/test';

export class ResultsPage {
  constructor(readonly page: Page) {}

  get scoreboard() {
    return this.page.getByRole('table', { name: 'Team scoreboard' });
  }

  async expectScore(team: string, rounds: number[], total: number) {
    const row = this.scoreboard.getByRole('row').filter({
      has: this.page.getByRole('rowheader', { name: team, exact: true }),
    });
    await expect(row.getByRole('cell')).toHaveText([...rounds, total].map(String));
  }

  async playAgain() {
    await this.page.getByRole('button', { name: 'Play again', exact: true }).click();
    await expect(this.page).toHaveURL(/\/team-setup$/);
    await expect(this.page.getByRole('textbox', { name: 'Player name' })).toBeEmpty();
  }
}
