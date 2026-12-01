import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { TimerService } from '../../../core/services/timer.service';
import { mobile } from '../../../testing/storybook/providers';
import { TurnTimer } from './turn-timer';

@Component({
  selector: 'app-timer-story',
  imports: [TurnTimer, MatButtonModule],
  template: `
    <app-turn-timer [seconds]="timer.remaining()" [expired]="expired()" />
    <div class="actions">
      <button mat-flat-button (click)="start()">Start timer</button>
      <button mat-stroked-button [disabled]="!timer.running()" (click)="timer.stop()">
        Stop timer
      </button>
      <button mat-button (click)="expire()">Run short turn</button>
    </div>
  `,
})
class TimerStory {
  readonly timer = inject(TimerService);
  readonly expired = signal(false);
  start() {
    this.expired.set(false);
    this.timer.start(Date.now() + 60_000, () => this.expired.set(true));
  }
  expire() {
    this.timer.start(Date.now() + 200, () => this.expired.set(true));
  }
}

const meta = {
  title: 'Gameplay/Timer',
  component: TurnTimer,
  parameters: {
    docs: {
      description: {
        component:
          'Accessible time/progress presentation. Static inputs keep screenshots stable; the interaction host exercises the real TimerService start, stop and expiration lifecycle.',
      },
    },
  },
  args: { seconds: 45 },
} satisfies Meta<TurnTimer>;
export default meta;
type Story = StoryObj<TurnTimer>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('timer', { name: 'Seconds remaining' })).toHaveTextContent('45s');
    await expect(canvas.getByRole('progressbar', { name: 'Turn time remaining' })).toHaveAttribute(
      'aria-valuenow',
      '75',
    );
  },
};
export const Stopped: Story = { args: { seconds: 0 } };
export const Expired: Story = { args: { seconds: 0, expired: true } };
export const Mobile: Story = { globals: mobile };
export const StartsStopsAndExpires: Story = {
  tags: ['!visual'],
  render: () => ({ moduleMetadata: { imports: [TimerStory] }, template: '<app-timer-story />' }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Start timer' }));
    await expect(canvas.getByRole('timer')).toHaveTextContent('60s');
    await expect(canvas.getByRole('button', { name: 'Stop timer' })).toBeEnabled();
    await userEvent.click(canvas.getByRole('button', { name: 'Stop timer' }));
    await expect(canvas.getByRole('timer')).toHaveTextContent('0s');
    await expect(canvas.getByRole('button', { name: 'Stop timer' })).toBeDisabled();
    await userEvent.click(canvas.getByRole('button', { name: 'Run short turn' }));
    await waitFor(async () => expect(canvas.getByRole('status')).toHaveTextContent("Time's up!"));
    await expect(canvas.getByRole('timer')).toHaveTextContent('0s');
  },
};
