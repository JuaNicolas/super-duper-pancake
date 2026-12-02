import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { createDeck } from '../../testing/game-fixtures';
import { createGameState } from '../../testing/game-state-fixtures';
import { mobile, withGame } from '../../testing/storybook/providers';
import { DeckSelection } from './deck-selection';

const setup = createGameState();
setup.phase = 'deck-selection';
setup.deck = [];
setup.remainingCardIds = [];

const meta = {
  title: 'Setup/Deck selection',
  component: DeckSelection,
  decorators: [withGame(setup)],
  parameters: {
    docs: {
      description: {
        component:
          'Real deck-selection controls, the 50-card minimum and surfaced service failures. Cross-route custom-deck selection is exercised by E2E.',
      },
    },
  },
} satisfies Meta<DeckSelection>;
export default meta;
type Story = StoryObj<DeckSelection>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Party classics' })).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: 'Play this deck: Party classics' }),
    ).toBeEnabled();
  },
};
export const InsufficientCards: Story = {
  decorators: [withGame(setup, [createDeck(49)])],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas
      .getByRole('heading', { name: 'Test deck' })
      .closest<HTMLElement>('mat-card');
    await expect(
      within(card!).getByRole('button', { name: 'Play this deck: Test deck' }),
    ).toBeDisabled();
    await expect(within(card!).getByText('Add 1 more characters to play.')).toBeVisible();
  },
};
export const Error: Story = {
  decorators: [withGame(createGameState())],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Play this deck: Party classics' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('Set up your teams first.');
  },
};
export const Mobile: Story = { globals: mobile };
