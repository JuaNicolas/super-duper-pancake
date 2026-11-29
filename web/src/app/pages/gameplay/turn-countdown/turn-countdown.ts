import {
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslatePipe } from '../../../shared/translate.pipe';

@Component({
  imports: [CdkTrapFocus, TranslatePipe],
  selector: 'app-turn-countdown',
  templateUrl: './turn-countdown.html',
  styleUrl: './turn-countdown.scss',
})
export class TurnCountdown {
  readonly step = signal<number | 'go'>(3);
  readonly completed = output<void>();
  private readonly value = viewChild<ElementRef<HTMLElement>>('countdownValue');
  private timeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.timeout !== null) clearTimeout(this.timeout);
    });
    effect(() => this.value()?.nativeElement.focus());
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
