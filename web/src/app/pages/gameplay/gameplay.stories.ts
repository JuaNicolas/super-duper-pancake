import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { createGameState } from '../../testing/game-state-fixtures';
import { mobile, withGame } from '../../testing/storybook/providers';
import { Gameplay } from './gameplay';

const meta = {
  title: 'Gameplay/Turn flow',
  component: Gameplay,
  parameters: {
    docs: {
      description: {
        component:
          'The real handoff-to-countdown-to-card integration, using legal saved state and real game commands. Cards and the turn timer stay absent until confirmation and countdown completion.',
      },
    },
  },
  decorators: [withGame(createGameState())],
} satisfies Meta<Gameplay>;
export default meta;
type Story = StoryObj<Gameplay>;

export const Default: Story = {};
export const ConfirmsBeforeStarting: Story = {
  tags: ['!visual'],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('timer')).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Start Turn' }));
    await expect(canvas.getByRole('dialog', { name: 'Turn countdown' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Start Turn' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    await expect(canvas.queryByRole('timer')).not.toBeInTheDocument();
    const correct = await canvas.findByRole('button', { name: 'Correct +1' }, { timeout: 6000 });
    await expect(canvas.getByRole('timer')).toHaveTextContent('60s');
    await expect(canvas.getByRole('region', { name: 'Current card' })).toBeVisible();
    await userEvent.click(correct);
    await expect(canvas.getByRole('status')).toHaveTextContent('49 / 50 cards remaining');
  },
};
export const Mobile: Story = { globals: mobile };
