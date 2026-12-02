import { Component, input } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TURN_DURATION_SECONDS } from '../../../core/game-rules';
import { TranslatePipe } from '../../../shared/translate.pipe';

@Component({
  selector: 'app-turn-timer',
  imports: [MatProgressBarModule, TranslatePipe],
  template: `
    <div class="turn-timer">
      <span>{{ 'game.timeLeft' | translate }}</span>
      <strong role="timer" [attr.aria-label]="'game.secondsLabel' | translate">{{
        'game.seconds' | translate: { seconds: seconds() }
      }}</strong>
      <mat-progress-bar
        mode="determinate"
        [value]="(seconds() / duration()) * 100"
        [attr.aria-label]="'game.timerLabel' | translate"
      />
      @if (expired()) {
        <p role="status">{{ 'app.timeUp' | translate }}</p>
      }
    </div>
  `,
  styles: `
    .turn-timer {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 0.5rem;
      margin: 1.25rem 0;
      color: #625c73;
      font-weight: 600;
    }
    strong {
      color: #5125a1;
      font-size: 1.75rem;
      font-variant-numeric: tabular-nums;
    }
    mat-progress-bar,
    p {
      grid-column: 1 / -1;
      border-radius: 1rem;
    }
    @media (max-width: 520px), (max-height: 500px) {
      .turn-timer {
        gap: 0.125rem;
        margin: 0;
        padding: 0.375rem 0;
      }
      strong {
        font-size: 1.35rem;
      }
    }
  `,
})
export class TurnTimer {
  readonly seconds = input.required<number>();
  readonly duration = input(TURN_DURATION_SECONDS);
  readonly expired = input(false);
}
