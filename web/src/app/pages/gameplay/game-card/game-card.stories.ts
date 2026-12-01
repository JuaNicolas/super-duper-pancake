import { Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { createDeck } from '../../../testing/game-fixtures';
import { mobile } from '../../../testing/storybook/providers';
import { GameCard } from './game-card';

const card = createDeck().cards[0];

@Component({
  selector: 'app-card-story',
  imports: [GameCard, MatButtonModule],
  template: `
    <app-game-card [card]="card" [revealed]="revealed()" />
    <button mat-flat-button (click)="revealed.set(!revealed())">Toggle card visibility</button>
  `,
})
class CardStory {
  readonly card = card;
  readonly revealed = signal(false);
}

const meta = {
  title: 'Gameplay/Card',
  component: GameCard,
  parameters: {
    docs: {
      description: {
        component:
          'The gameplay card presentation, including swipe feedback. Hidden and empty states omit the character name from the DOM. Revealing moves focus to the card heading.',
      },
    },
  },
  args: { card },
} satisfies Meta<GameCard>;
export default meta;
type Story = StoryObj<GameCard>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { name: card.name })).toBeVisible();
  },
};
export const Hidden: Story = {
  args: { revealed: false },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText(card.name)).not.toBeInTheDocument();
  },
};
export const Empty: Story = { args: { card: null } };
export const Revealed: Story = { args: { canPass: true } };
export const Mobile: Story = { globals: mobile };
export const RevealAndHide: Story = {
  render: () => ({ moduleMetadata: { imports: [CardStory] }, template: '<app-card-story />' }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText(card.name)).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Toggle card visibility' }));
    await expect(canvas.getByRole('heading', { name: card.name })).toHaveFocus();
    await userEvent.click(canvas.getByRole('button', { name: 'Toggle card visibility' }));
    await expect(canvas.queryByText(card.name)).not.toBeInTheDocument();
  },
};
