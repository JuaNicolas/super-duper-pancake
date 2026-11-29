import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { GameService } from '../../core/services/game.service';
import { Scoreboard } from '../../shared/scoreboard/scoreboard';

@Component({
  imports: [MatButtonModule, MatCardModule, Scoreboard],
  selector: 'app-round-summary',
  styleUrl: './round-summary.scss',
  templateUrl: './round-summary.html',
})
export class RoundSummary {
  readonly game = inject(GameService);
  private readonly router = inject(Router);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('summaryHeading');
  readonly statistics = computed(() => {
    const state = this.game.state();
    if (!state) return [];
    return this.game.scores().map((score) => {
      const turns = state.turns.filter(
        (turn) => turn.round === state.round && turn.teamId === score.teamId,
      );
      const guessedIds = new Set(turns.flatMap((turn) => turn.correctCardIds));
      return {
        ...score,
        roundScore: score.rounds[state.round - 1],
        guessedCards: state.deck.filter((card) => guessedIds.has(card.id)),
        turns: turns.length,
        passes: turns.reduce((count, turn) => count + turn.passedCardIds.length, 0),
      };
    });
  });
  readonly upcomingRound = computed(() => {
    switch (this.game.state()?.round) {
      case 1:
        return {
          round: 2,
          title: 'One word only',
          rules:
            "Only one word may be spoken per card, never the character's name or a part of it. Passing is allowed.",
        };
      case 2:
        return {
          round: 3,
          title: 'Mime only',
          rules: 'No speaking or sound effects. Act out the character. Passing is allowed.',
        };
      default:
        return null;
    }
  });

  constructor() {
    effect(() => this.heading()?.nativeElement.focus());
  }

  continue(): void {
    this.game.nextRound();
    void this.router.navigate(['/gameplay']);
  }
}
