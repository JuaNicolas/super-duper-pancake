import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { mobile, storyProviders } from '../../testing/storybook/providers';
import { createDeck } from '../../testing/game-fixtures';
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

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Party classics' })).toBeVisible();
    await expect(canvas.getByText(/\d+ characters · Built-in/)).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  },
};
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
export const ImportsPastedJson: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const deck = createDeck(2);
    const json = canvas.getByRole('textbox', { name: 'Deck JSON' });
    await userEvent.click(json);
    await userEvent.paste(JSON.stringify(deck));
    await userEvent.click(canvas.getByRole('button', { name: 'Import JSON' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('Deck imported.');
    await expect(canvas.getByRole('heading', { name: deck.name })).toBeVisible();
    await userEvent.clear(json);
    await userEvent.type(json, 'invalid');
    await userEvent.click(canvas.getByRole('button', { name: 'Import JSON' }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('The deck file is not valid JSON.');
    await expect(canvas.getByRole('heading', { name: deck.name })).toBeVisible();
  },
};
export const ImportCollision: Story = {
  decorators: [
    applicationConfig({
      providers: storyProviders(null, [createDeck(2, { id: 'existing', name: 'Existing deck' })]),
    }),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('textbox', { name: 'Deck JSON' }));
    await userEvent.paste(JSON.stringify(createDeck(2, { id: 'existing', name: 'Incoming deck' })));
    await userEvent.click(canvas.getByRole('button', { name: 'Import JSON' }));
    const choices = canvas.getByRole('region', { name: 'Deck ID already exists' });
    await expect(choices).toHaveTextContent('Existing deck');
    await expect(within(choices).getByRole('button', { name: 'Import as copy' })).toBeVisible();
    await expect(
      within(choices).getByRole('button', { name: 'Replace existing deck' }),
    ).toBeVisible();
    await expect(within(choices).getByRole('button', { name: 'Cancel import' })).toBeVisible();
  },
};
export const Mobile: Story = { globals: mobile };
