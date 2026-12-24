import { DestroyRef, Injectable, InjectionToken, inject, signal } from '@angular/core';
import { ClarityService } from './clarity.service';
import { StorageService } from './storage.service';

declare const __CLARITY_PROJECT_ID__: string | undefined;

export const CLARITY_PROJECT_ID = new InjectionToken<string>('Clarity project ID', {
  factory: () => (typeof __CLARITY_PROJECT_ID__ === 'undefined' ? '' : __CLARITY_PROJECT_ID__),
});
export const RELOAD_FOR_ANALYTICS = new InjectionToken<() => void>(
  'Reload after analytics change',
  {
    factory: () => () => window.location.reload(),
  },
);
export const ANALYTICS_CONSENT_KEY = 'party-cards.analytics-consent.v1';

type ConsentChoice = 'accepted' | 'declined';

export type AnalyticsEvent =
  | 'app_start'
  | 'view_home'
  | 'view_team_setup'
  | 'view_deck_selection'
  | 'view_decks'
  | 'view_gameplay'
  | 'view_round_summary'
  | 'view_final_results'
  | 'view_rules'
  | 'view_settings'
  | 'game_created'
  | 'game_resumed'
  | 'player_added'
  | 'player_removed'
  | 'teams_balanced'
  | 'player_moved'
  | 'teams_configured'
  | 'game_started'
  | 'turn_started'
  | 'card_correct'
  | 'card_passed'
  | 'card_missed'
  | 'turn_finished'
  | 'turn_expired'
  | 'round_completed'
  | 'round_started'
  | 'game_completed'
  | 'deck_edit_started'
  | 'deck_copy_started'
  | 'deck_created'
  | 'deck_updated'
  | 'deck_deleted'
  | 'deck_imported'
  | 'deck_import_cancelled'
  | 'deck_exported'
  | 'language_changed'
  | 'sound_enable_requested';

@Injectable({ providedIn: 'root' })
export class AnalyticsConsentService {
  private readonly projectId = inject(CLARITY_PROJECT_ID);
  private readonly clarity = inject(ClarityService);
  private readonly storage = inject(StorageService);
  private readonly reload = inject(RELOAD_FOR_ANALYTICS);
  private readonly choiceValue = signal<ConsentChoice | 'pending'>('pending');
  private readonly errorValue = signal(false);
  private readonly activeValue = signal(false);
  private initialized = false;
  private withdrawalPending = false;

  readonly enabled = !!this.projectId;
  readonly choice = this.choiceValue.asReadonly();
  readonly error = this.errorValue.asReadonly();
  readonly active = this.activeValue.asReadonly();

  constructor() {
    if (!this.enabled || typeof window === 'undefined') return;

    this.applyStoredChoice();
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) this.applyStoredChoice();
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  choose(choice: ConsentChoice): void {
    this.errorValue.set(false);
    if (!this.storage.write(ANALYTICS_CONSENT_KEY, choice)) {
      if (choice === 'declined') {
        this.withdrawalPending = true;
        this.activeValue.set(false);
        if (this.initialized) {
          try {
            this.denyConsent();
          } catch (error) {
            console.error('Clarity consent could not be withdrawn:', error);
          }
        }
      }
      this.errorValue.set(true);
      return;
    }
    this.withdrawalPending = false;
    this.applyChoice(choice);
  }

  track(event: AnalyticsEvent): void {
    if (!this.active() || this.choiceValue() !== 'accepted') return;
    try {
      this.clarity.event(event);
    } catch (error) {
      console.error('Clarity event could not be sent:', error);
      this.errorValue.set(true);
    }
  }

  private applyStoredChoice(): void {
    if (this.withdrawalPending) return;
    const value = this.storage.read<unknown>(ANALYTICS_CONSENT_KEY);
    this.applyChoice(value === 'accepted' || value === 'declined' ? value : 'pending');
  }

  private applyChoice(choice: ConsentChoice | 'pending'): void {
    this.choiceValue.set(choice);
    if (choice === 'accepted' && !this.active()) {
      try {
        if (this.clarity.init(this.projectId)) {
          this.initialized = true;
          this.clarity.consentV2({ ad_Storage: 'denied', analytics_Storage: 'granted' });
          this.activeValue.set(true);
          this.track('app_start');
        }
      } catch (error) {
        console.error('Clarity could not start:', error);
        this.errorValue.set(true);
      }
    } else if (choice !== 'accepted' && this.initialized) {
      this.activeValue.set(false);
      try {
        this.denyConsent();
      } finally {
        this.reload();
      }
    }
  }

  private denyConsent(): void {
    this.clarity.consentV2({ ad_Storage: 'denied', analytics_Storage: 'denied' });
    this.clarity.consent(false);
  }
}
