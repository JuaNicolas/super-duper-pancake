import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { GAME_CARD_COUNT, ROUND_RULES, TURN_DURATION_SECONDS } from '../../../core/game-rules';
import { Round } from '../../../core/models/game.models';
import { TranslatePipe } from '../../../shared/translate.pipe';

@Component({
  selector: 'app-turn-confirmation',
  imports: [MatButtonModule, MatCardModule, TranslatePipe],
  templateUrl: './turn-confirmation.html',
  styleUrl: './turn-confirmation.scss',
})
export class TurnConfirmation {
  readonly team = input.required<string>();
  readonly player = input.required<string>();
  readonly round = input<Round>(1);
  readonly remaining = input(GAME_CARD_COUNT);
  readonly disabled = input(false);
  readonly confirmed = output<void>();
  readonly roundRules = ROUND_RULES;
  readonly duration = TURN_DURATION_SECONDS;
  readonly cardCount = GAME_CARD_COUNT;
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  constructor() {
    effect(() => this.heading()?.nativeElement.focus());
  }
}
