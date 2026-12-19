import { expect, type Page } from '@playwright/test';

export class GamePage {
  constructor(readonly page: Page) {}

  get handoff() {
    return this.page.getByRole('heading', { name: 'Pass the device to the clue giver' });
  }
  get countdown() {
    return this.page.getByRole('dialog', { name: 'Turn countdown' });
  }
  get card() {
    return this.page.getByRole('region', { name: 'Current card' }).getByRole('heading');
  }
  get correct() {
    return this.page.getByRole('button', { name: 'Correct +1', exact: true });
  }
  get pass() {
    return this.page.getByRole('button', { name: 'Pass', exact: true });
  }
  get missed() {
    return this.page.getByRole('button', { name: 'Wrong guess', exact: true });
  }
  get timer() {
    return this.page.getByRole('timer', { name: 'Seconds remaining' });
  }

  async goto() {
    await this.page.goto('/gameplay');
    await expect(this.handoff).toBeVisible();
  }

  async confirmTurn() {
    await expect(this.handoff).toBeVisible();
    await expect(this.card).toBeHidden();
    await this.page.getByRole('button', { name: 'Start Turn', exact: true }).click();
    await expect(this.countdown).toBeVisible();
  }

  async finishCountdown() {
    // runFor executes each nested countdown callback, unlike fastForward.
    await this.page.clock.runFor(3300);
    await expect(this.countdown).toBeHidden();
    await expect(this.card).toBeVisible();
    await expect(this.timer).toHaveText('60s');
  }

  async startTurn() {
    await this.confirmTurn();
    await this.finishCountdown();
  }

  async guessCards(count: number) {
    for (let index = 0; index < count; index++) await this.correct.click();
  }

  async endTurn() {
    await this.page.getByRole('button', { name: 'End turn early', exact: true }).click();
    await expect(this.handoff).toBeVisible();
  }

  async nextRound() {
    await this.page.getByRole('button', { name: 'Start Next Round', exact: true }).click();
    await expect(this.handoff).toBeVisible();
    await expect(this.timer).toBeHidden();
  }
}
