import { Component, DestroyRef, ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslatePipe } from '../../../shared/translate.pipe';
import { CountdownAccessibilityService } from '../../../core/services/countdown-accessibility.service';

@Component({
  selector: 'app-countdown-screen',
  imports: [CdkTrapFocus, TranslatePipe],
  templateUrl: './countdown-screen.html',
  styleUrl: './countdown-screen.scss',
})
export class CountdownScreen {
  readonly step = input<number | 'go'>(3);
  private readonly value = viewChild<ElementRef<HTMLElement>>('countdownValue');

  constructor() {
    const countdown = inject(CountdownAccessibilityService);
    countdown.active.set(true);
    inject(DestroyRef).onDestroy(() => countdown.active.set(false));
    effect(() => this.value()?.nativeElement.focus());
  }
}
