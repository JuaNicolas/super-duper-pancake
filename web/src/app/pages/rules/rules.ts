import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { GAME_CARD_COUNT, ROUNDS, ROUND_RULES, TURN_DURATION_SECONDS } from '../../core/game-rules';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  imports: [RouterLink, MatButtonModule, TranslatePipe],
  selector: 'app-rules',
  styleUrl: './rules.scss',
  templateUrl: './rules.html',
})
export class Rules {
  readonly cardCount = GAME_CARD_COUNT;
  readonly turnDurationSeconds = TURN_DURATION_SECONDS;
  readonly rounds = ROUNDS;
  readonly roundRules = ROUND_RULES;
}
