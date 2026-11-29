import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { GameService } from '../../core/services/game.service';
import { Scoreboard } from '../../shared/scoreboard/scoreboard';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  imports: [RouterLink, MatButtonModule, Scoreboard, TranslatePipe],
  selector: 'app-final-results',
  styleUrl: './final-results.scss',
  templateUrl: './final-results.html',
})
export class FinalResults {
  private readonly translation = inject(TranslationService);
  readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly totalPoints = computed(() =>
    this.game.scores().reduce((total, score) => total + score.total, 0),
  );
  readonly winner = computed(() => {
    const scores = this.game.scores();
    if (scores.length !== 2 || scores[0].total === scores[1].total)
      return this.translation.translate('results.tie');
    return this.translation.translate('results.winner', {
      name: scores[0].total > scores[1].total ? scores[0].name : scores[1].name,
    });
  });

  again(): void {
    this.game.newGame();
    void this.router.navigate(['/team-setup']);
  }
}
