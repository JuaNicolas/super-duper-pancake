import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { DeckService } from '../../core/services/deck.service';
import { GameService } from '../../core/services/game.service';
import { Deck } from '../../core/models/game.models';
import { GAME_CARD_COUNT } from '../../core/game-rules';
import { translatedMessage } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  imports: [RouterLink, MatButtonModule, MatCardModule, TranslatePipe],
  selector: 'app-deck-selection',
  styleUrl: './deck-selection.scss',
  templateUrl: './deck-selection.html',
})
export class DeckSelection {
  private readonly failure = translatedMessage();
  readonly decks = inject(DeckService);
  private readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly error = this.failure.text;
  readonly cardCount = GAME_CARD_COUNT;

  select(deck: Deck): void {
    try {
      this.game.startGame(deck);
      void this.router.navigate(['/gameplay']);
    } catch (error) {
      this.failure.fromError(error, 'errors.startGame');
    }
  }
}
