import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { TranslatePipe } from '../translate.pipe';
import { mobile } from '../../testing/storybook/providers';

@Component({
  selector: 'app-button-examples',
  imports: [MatButtonModule, TranslatePipe],
  template: `
    <div class="actions">
      <button mat-flat-button [disabled]="disabled()" (click)="activated.emit()">
        {{ 'game.start' | translate }}
      </button>
      <button mat-stroked-button [disabled]="disabled()">{{ 'game.pass' | translate }}</button>
      <button mat-button [disabled]="disabled()">{{ 'common.dismiss' | translate }}</button>
    </div>
  `,
})
class ButtonExamples {
  readonly disabled = input(false);
  readonly activated = output<void>();
}

const meta = {
  title: 'Shared/Buttons',
  component: ButtonExamples,
  parameters: {
    docs: {
      description: {
        component:
          'The application uses Angular Material flat, outlined and text buttons. Disabled is the supported unavailable state; actions are synchronous.',
      },
    },
  },
  args: { activated: fn() },
} satisfies Meta<ButtonExamples>;
export default meta;
type Story = StoryObj<ButtonExamples>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const start = within(canvasElement).getByRole('button', { name: 'Start Turn' });
    start.focus();
    await userEvent.keyboard('{Enter}');
    await expect(args.activated).toHaveBeenCalledTimes(1);
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button', { name: 'Pass' })).toHaveFocus();
  },
};
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    const buttons = within(canvasElement).getAllByRole('button');
    for (const button of buttons) await expect(button).toBeDisabled();
    await expect(args.activated).not.toHaveBeenCalled();
  },
};
export const Mobile: Story = { globals: mobile };
