import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { createTeams } from '../../testing/game-fixtures';
import { mobile } from '../../testing/storybook/providers';
import { TeamSelector } from './team-selector';

const meta = {
  title: 'Setup/Team selector',
  component: TeamSelector,
  parameters: {
    docs: {
      description: {
        component:
          'Displays multiple team rosters and emits the player ID to move. The setup page owns mutations and validation; an empty roster renders no teams.',
      },
    },
  },
  args: { teams: createTeams(), playerMoved: fn() },
} satisfies Meta<TeamSelector>;
export default meta;
type Story = StoryObj<TeamSelector>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('heading')).toHaveLength(2);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Switch team: Move Player A1 to the next team' }),
    );
    await expect(args.playerMoved).toHaveBeenCalledWith('A1');
  },
};
export const Empty: Story = { args: { teams: [] } };
export const OddRoster: Story = { args: { teams: createTeams([3, 2]) } };
export const FiveTeams: Story = { args: { teams: createTeams([2, 2, 2, 2, 2]) } };
export const Mobile: Story = { globals: mobile };
