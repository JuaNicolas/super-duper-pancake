import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { completedGame, mobile, withGame } from '../../testing/storybook/providers';
import { RoundSummary } from './round-summary';

const meta = {
  title: 'Results/Round summary',
  component: RoundSummary,
  parameters: {
    docs: {
      description: {
        component:
          'Completed-round statistics, guessed-card disclosures and upcoming rules. Scores derive from real turn history; a team can legitimately have no guesses. Missing game state is route-guarded.',
      },
    },
  },
  decorators: [withGame(completedGame())],
} satisfies Meta<RoundSummary>;
export default meta;
type Story = StoryObj<RoundSummary>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Round 1 complete!' })).toHaveFocus();
    await expect(canvas.getByText('Cards guessed: 0')).toBeVisible();
    await expect(
      canvas.getByText('Cards guessed: 50', { exact: true }).getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44);
    await userEvent.click(canvas.getByText('Cards guessed: 50', { exact: true }));
    await expect(
      canvas.getByRole('list', { name: 'Cards guessed by Team A' }).children,
    ).toHaveLength(50);
  },
};
export const NoGuessesForSecondTeam: Story = {};
export const RoundTwo: Story = { decorators: [withGame(completedGame(2))] };
export const Mobile: Story = { globals: mobile };
