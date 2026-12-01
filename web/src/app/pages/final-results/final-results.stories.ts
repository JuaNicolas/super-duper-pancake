import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, within } from 'storybook/test';
import { completedGame, mobile, withGame } from '../../testing/storybook/providers';
import { FinalResults } from './final-results';

const tied = completedGame(3);
const last = tied.turns[2];
last.correctCardIds = tied.deck.slice(0, 25).map((card) => card.id);
tied.turns.push({
  ...last,
  id: 'tie-last-turn',
  teamId: tied.teams[1].id,
  playerId: tied.teams[1].players[1].id,
  correctCardIds: tied.deck.slice(25).map((card) => card.id),
  startedAt: last.startedAt + 2000,
  endsAt: last.endsAt + 2000,
  endedAt: last.startedAt + 3000,
});
tied.activeTeamIndex = 0;
tied.playerIndices = [0, 0];

const secondTeamWins = structuredClone(tied);
secondTeamWins.turns[2].correctCardIds = [];
secondTeamWins.turns[3].correctCardIds = secondTeamWins.deck.map((card) => card.id);

const meta = {
  title: 'Results/Final results',
  component: FinalResults,
  parameters: {
    docs: {
      description: {
        component:
          'Final winner or tie and round-by-round totals from persisted history. These are terminal states, not asynchronous loading/error views. Play again is covered by the application E2E journey.',
      },
    },
  },
  decorators: [withGame(completedGame(3))],
} satisfies Meta<FinalResults>;
export default meta;
type Story = StoryObj<FinalResults>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Team A wins!' })).toBeVisible();
    await expect(canvas.getByRole('table', { name: 'Team scoreboard' })).toBeVisible();
    await expect(canvas.getByText('100', { exact: true })).toBeVisible();
  },
};
export const Tie: Story = {
  decorators: [withGame(tied)],
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { name: "It's a tie!" })).toBeVisible();
  },
};
export const SecondTeamWins: Story = {
  decorators: [withGame(secondTeamWins)],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Team B wins!' })).toBeVisible();
    await expect(canvas.getByRole('row', { name: 'Team B 0 50 50 100' })).toBeVisible();
  },
};
export const Mobile: Story = { globals: mobile };
