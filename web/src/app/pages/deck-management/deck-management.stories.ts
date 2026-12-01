import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { mobile } from '../../testing/storybook/providers';
import { DeckManagement } from './deck-management';

const meta = {
  title: 'Decks/Editor form controls',
  component: DeckManagement,
  parameters: {
    docs: {
      description: {
        component:
          'Real deck-name, multiline-character, file and JSON controls. The Error story triggers malformed JSON validation. Nothing is fetched from a backend.',
      },
    },
  },
} satisfies Meta<DeckManagement>;
export default meta;
type Story = StoryObj<DeckManagement>;

export const Default: Story = {};
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('textbox', { name: 'Deck name' })).toHaveValue('');
    await expect(canvas.getByRole('button', { name: 'Import JSON' })).toBeDisabled();
  },
};
export const Error: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Deck JSON' }), 'invalid');
    await userEvent.click(canvas.getByRole('button', { name: 'Import JSON' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('The deck file is not valid JSON.');
  },
};
export const Mobile: Story = { globals: mobile };
