import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { createTeams } from '../../testing/game-fixtures';
import { mobile } from '../../testing/storybook/providers';
import { Scoreboard } from './scoreboard';

const scores = createTeams().map((team, index) => ({
  teamId: team.id,
  name: team.name,
  total: index === 0 ? 75 : 50,
  rounds: index === 0 ? [25, 30, 20] : [25, 20, 5],
}));
const meta = {
  title: 'Shared/Scoreboard',
  component: Scoreboard,
  parameters: {
    docs: {
      description: {
        component:
          'Read-only totals and per-round scores with semantic table headers. Supports empty and zero-score inputs; has no loading or error lifecycle.',
      },
    },
  },
  args: { scores },
} satisfies Meta<Scoreboard>;
export default meta;
type Story = StoryObj<Scoreboard>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('table', { name: 'Team scoreboard' });
    await expect(within(table).getAllByRole('columnheader')).toHaveLength(5);
    await expect(within(table).getAllByRole('row')).toHaveLength(3);
    await expect(within(table).getByRole('rowheader', { name: 'Team A' })).toHaveAttribute(
      'scope',
      'row',
    );
  },
};
export const Empty: Story = { args: { scores: [] } };
export const ZeroScores: Story = {
  args: { scores: scores.map((score) => ({ ...score, rounds: [0, 0, 0], total: 0 })) },
};
export const Mobile: Story = { globals: mobile };
