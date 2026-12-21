import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { GameService } from './core/services/game.service';
import { TurnSoundService } from './core/services/turn-sound.service';
import { TranslatePipe } from './shared/translate.pipe';
import { StorageService } from './core/services/storage.service';
import { CountdownAccessibilityService } from './core/services/countdown-accessibility.service';
import { AnalyticsConsentService, AnalyticsEvent } from './core/services/analytics-consent.service';

const routeEvents: Record<string, AnalyticsEvent> = {
  '': 'view_home',
  'team-setup': 'view_team_setup',
  'deck-selection': 'view_deck_selection',
  decks: 'view_decks',
  gameplay: 'view_gameplay',
  'round-summary': 'view_round_summary',
  'final-results': 'view_final_results',
  rules: 'view_rules',
  settings: 'view_settings',
};

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  private activated = false;
  private trackedNavigationId: number | null = null;
  readonly game = inject(GameService);
  readonly turnSound = inject(TurnSoundService);
  readonly storage = inject(StorageService);
  readonly countdown = inject(CountdownAccessibilityService);
  readonly analytics = inject(AnalyticsConsentService);

  constructor() {
    effect(() => {
      if (!this.analytics.active()) return;
      const navigation = this.router.lastSuccessfulNavigation();
      if (!navigation || navigation.id === this.trackedNavigationId) return;
      const path = this.router.routerState.snapshot.root.firstChild?.routeConfig?.path;
      const event = path === undefined ? undefined : routeEvents[path];
      if (event) {
        this.trackedNavigationId = navigation.id;
        this.analytics.track(event);
      }
    });
  }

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
