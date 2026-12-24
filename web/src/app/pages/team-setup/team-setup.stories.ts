import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { mobile } from '../../testing/storybook/providers';
import { TeamSetup } from './team-setup';

const meta = {
  title: 'Setup/Player form controls',
  component: TeamSetup,
  parameters: {
    docs: {
      description: {
        component:
          'Real player-name and team-name controls, team-count selection, roster balancing and validation alerts. Empty and invalid states are reached through the same interactions as the application.',
      },
    },
  },
} satisfies Meta<TeamSetup>;
export default meta;
type Story = StoryObj<TeamSetup>;

export const Default: Story = {};
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('textbox', { name: 'Player name' })).toHaveValue('');
    await expect(
      canvas.getByRole('button', { name: 'Create / auto-balance teams' }),
    ).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Choose a deck' })).toBeDisabled();
  },
};
export const Error: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Player name' }), '   ');
    await userEvent.click(canvas.getByRole('button', { name: 'Add player' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('Enter a player name');
  },
};
export const Filled: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['Alex', 'Blair', 'Casey', 'Drew']) {
      await expect(
        canvas.getByRole('button', { name: 'Create / auto-balance teams' }),
      ).toBeDisabled();
      await expect(canvas.getByRole('button', { name: 'Choose a deck' })).toBeDisabled();
      await userEvent.type(canvas.getByRole('textbox', { name: 'Player name' }), `  ${name}  `);
      await userEvent.click(canvas.getByRole('button', { name: 'Add player' }));
    }
    await expect(canvas.getByRole('textbox', { name: 'Player name' })).toHaveValue('');
    await userEvent.click(canvas.getByRole('button', { name: 'Create / auto-balance teams' }));
    await expect(canvas.getAllByText('2 players', { exact: true })).toHaveLength(2);
    await expect(canvas.getByRole('button', { name: 'Choose a deck' })).toBeEnabled();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Switch team: Move Alex to the next team' }),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Choose a deck' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('at least two players per team');
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Alex' }));
    await expect(
      canvas.queryByRole('button', { name: 'Switch team: Move Alex to the next team' }),
    ).not.toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Create / auto-balance teams' }),
    ).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Choose a deck' })).toBeDisabled();
  },
};
export const ThreeTeams: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const name of ['Alex', 'Blair', 'Casey', 'Drew', 'Elliot', 'Frankie']) {
      await userEvent.type(canvas.getByRole('textbox', { name: 'Player name' }), name);
      await userEvent.click(canvas.getByRole('button', { name: 'Add player' }));
    }
    const count = canvas.getByRole('combobox', { name: 'Number of teams' });
    await userEvent.selectOptions(count, within(count).getByRole('option', { name: '3' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Create / auto-balance teams' }));
    await expect(canvas.getAllByText('2 players', { exact: true })).toHaveLength(3);
    await expect(canvas.getByRole('button', { name: 'Choose a deck' })).toBeEnabled();
  },
};
export const Mobile: Story = { globals: mobile };
