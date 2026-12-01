import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { TurnCountdown } from './turn-countdown';

const meta = {
  title: 'Gameplay/Live countdown',
  component: TurnCountdown,
  parameters: {
    docs: {
      description: {
        component:
          'Real 3, 2, 1, GO controller. Emits completion once after 3.3 seconds and cancels pending callbacks on destruction. Use the static Countdown dialog stories for screenshots.',
      },
    },
  },
  args: { completed: fn() },
  tags: ['!visual'],
} satisfies Meta<TurnCountdown>;
export default meta;
type Story = StoryObj<TurnCountdown>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).getByRole('dialog')).toBeVisible();
    await expect(args.completed).not.toHaveBeenCalled();
    await waitFor(async () => expect(args.completed).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await expect(within(canvasElement).getByText('GO!')).toBeVisible();
  },
};
