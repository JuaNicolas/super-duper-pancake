import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { GameService } from './core/services/game.service';
import { TurnSoundService } from './core/services/turn-sound.service';
import { TranslatePipe } from './shared/translate.pipe';
import { StorageService } from './core/services/storage.service';
import { CountdownAccessibilityService } from './core/services/countdown-accessibility.service';

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatToolbarModule,
    TranslatePipe,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private activated = false;
  readonly game = inject(GameService);
  readonly turnSound = inject(TurnSoundService);
  readonly storage = inject(StorageService);
  readonly countdown = inject(CountdownAccessibilityService);

  routeActivated(): void {
    if (!this.activated) {
      this.activated = true;
      return;
    }
    afterNextRender(
      () => {
        const main = this.main()?.nativeElement;
        if (!main || main.contains(this.document.activeElement)) return;
        const heading = main.querySelector<HTMLElement>('h1');
        if (heading) {
          if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
          heading.focus();
        } else {
          main.focus();
        }
      },
      { injector: this.injector },
    );
  }
}
