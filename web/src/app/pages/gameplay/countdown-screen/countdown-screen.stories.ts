import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { mobile } from '../../../testing/storybook/providers';
import { CountdownScreen } from './countdown-screen';

const meta = {
  title: 'Gameplay/Countdown dialog',
  component: CountdownScreen,
  parameters: {
    docs: {
      description: {
        component:
          'Static presentation of the application countdown modal. Named, described and focus-trapped in both tab directions. For actual timing and completion see Live countdown.',
      },
    },
  },
  args: { step: 3 },
} satisfies Meta<CountdownScreen>;
export default meta;
type Story = StoryObj<CountdownScreen>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = canvas.getByRole('dialog', { name: 'Turn countdown' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toHaveAttribute('aria-describedby', 'countdown-hint');
    const value = canvas.getByText('3');
    await expect(value.parentElement).toHaveFocus();
    await userEvent.tab();
    await expect(value.parentElement).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(value.parentElement).toHaveFocus();
  },
};
export const Two: Story = { args: { step: 2 } };
export const One: Story = { args: { step: 1 } };
export const Go: Story = { args: { step: 'go' } };
export const Mobile: Story = { globals: mobile };
