import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslatePipe } from '../../../shared/translate.pipe';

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
    effect(() => this.value()?.nativeElement.focus());
  }
}
