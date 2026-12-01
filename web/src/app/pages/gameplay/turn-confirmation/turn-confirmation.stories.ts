import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { createTeams } from '../../../testing/game-fixtures';
import { mobile } from '../../../testing/storybook/providers';
import { TurnConfirmation } from './turn-confirmation';

const team = createTeams()[0];
const meta = {
  title: 'Gameplay/Turn confirmation',
  component: TurnConfirmation,
  parameters: {
    docs: {
      description: {
        component:
          'Device handoff with team, clue giver and round-specific rules. Focus starts on the heading; only the Start Turn control emits confirmation. The gameplay controller owns duplicate-start protection.',
      },
    },
  },
  args: { team: team.name, player: team.players[0].name, confirmed: fn() },
} satisfies Meta<TurnConfirmation>;
export default meta;
type Story = StoryObj<TurnConfirmation>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const heading = canvas.getByRole('heading', { level: 1 });
    await expect(heading).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.confirmed).not.toHaveBeenCalled();
    const button = canvas.getByRole('button', { name: 'Start Turn' });
    await expect(button).toHaveAttribute('aria-describedby', 'handoff-clock');
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(args.confirmed).toHaveBeenCalledTimes(1);
  },
};
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Start Turn' });
    await expect(button).toBeDisabled();
    await expect(args.confirmed).not.toHaveBeenCalled();
  },
};
export const OneWord: Story = { args: { round: 2 } };
export const Mime: Story = { args: { round: 3 } };
export const Mobile: Story = { globals: mobile };
