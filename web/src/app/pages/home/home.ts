import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GameService } from '../../core/services/game.service';
import { gamePath } from '../../core/game-path';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

@Component({
  imports: [RouterLink, TranslatePipe],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly translation = inject(TranslationService);
  readonly game = inject(GameService);
  readonly analytics = inject(AnalyticsConsentService);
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
