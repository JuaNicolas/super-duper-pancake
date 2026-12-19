import { Component, signal, type EnvironmentProviders, type Provider } from '@angular/core';
import { provideRouter } from '@angular/router';
import { applicationConfig } from '@storybook/angular-vite';
import { provideTranslations } from '../../core/i18n/translation.service';
import { GAME_STORAGE_KEY } from '../../core/services/game.service';
import { DECK_STORAGE_KEY } from '../../core/services/deck.service';
import { StorageService } from '../../core/services/storage.service';
import { TurnSoundService } from '../../core/services/turn-sound.service';
import { createGameState } from '../game-state-fixtures';
import type { Deck, GameState } from '../../core/models/game.models';

class StoryStorage extends StorageService {
  private readonly values: Map<string, unknown>;

  constructor(game: GameState | null, decks: Deck[]) {
    super();
    this.values = new Map<string, unknown>([['party-cards.language.v1', 'en']]);
    if (game) this.values.set(GAME_STORAGE_KEY, structuredClone(game));
    this.values.set(DECK_STORAGE_KEY, structuredClone(decks));
  }

  override read<T>(key: string): T | null {
    return this.values.has(key) ? (structuredClone(this.values.get(key)) as T) : null;
  }

  override has(key: string): boolean {
    return this.values.has(key);
  }

  override write(key: string, value: unknown): boolean {
    this.values.set(key, structuredClone(value));
    return true;
  }

  override remove(key: string): void {
    this.values.delete(key);
  }
}

@Component({ selector: 'app-story-destination', template: '' })
class StoryDestination {}

export function storyProviders(
  game: GameState | null = null,
  decks: Deck[] = [],
): (Provider | EnvironmentProviders)[] {
  return [
    ...provideTranslations(),
    provideRouter([{ path: '**', component: StoryDestination }]),
    { provide: StorageService, useFactory: () => new StoryStorage(game, decks) },
    {
      provide: TurnSoundService,
      useValue: {
        enable: () => {},
        play: () => {},
        status: signal<'ready'>('ready').asReadonly(),
        lastPlaySucceeded: signal(true).asReadonly(),
      } satisfies Pick<TurnSoundService, 'enable' | 'play' | 'status' | 'lastPlaySucceeded'>,
    },
  ];
}

export const withGame = (state: GameState, decks: Deck[] = []) =>
  applicationConfig({ providers: storyProviders(state, decks) });

export const mobile = {
  viewport: { value: 'mobile', isRotated: false },
};

export function completedGame(round: 1 | 2 | 3 = 1): GameState {
  return createGameState({ round, remaining: 0 });
}
