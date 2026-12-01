import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { CountdownScreen } from '../countdown-screen/countdown-screen';

@Component({
  imports: [CountdownScreen],
  selector: 'app-turn-countdown',
  template: '<app-countdown-screen [step]="step()" />',
})
export class TurnCountdown {
  readonly step = signal<number | 'go'>(3);
  readonly completed = output<void>();
  private timeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.timeout !== null) clearTimeout(this.timeout);
    });
    this.advance();
  }

  private advance(): void {
    this.timeout = setTimeout(
      () => {
        this.timeout = null;
        const step = this.step();
        if (step === 'go') {
          this.completed.emit();
        } else {
          this.step.set(step === 1 ? 'go' : step - 1);
          this.advance();
        }
      },
      this.step() === 'go' ? 300 : 1000,
    );
  }
}
