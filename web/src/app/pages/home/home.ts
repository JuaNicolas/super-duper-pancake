import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { GameService } from '../../core/services/game.service';
import { gamePath } from '../../core/game-path';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  imports: [RouterLink, MatButtonModule, MatCardModule, TranslatePipe],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly translation = inject(TranslationService);
  readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly gamePath = gamePath;

  start(): void {
    if (
      (this.game.state() || this.game.invalidSave()) &&
      !window.confirm(this.translation.translate('home.replace'))
    )
      return;
    this.game.newGame(this.game.invalidSave());
    void this.router.navigate(['/team-setup']);
  }
}
