import { GameState } from './models/game.models';

export function gamePath(phase: GameState['phase'] | undefined): string {
  switch (phase) {
    case 'deck-selection':
      return '/deck-selection';
    case 'playing':
      return '/gameplay';
    case 'round-summary':
      return '/round-summary';
    case 'finished':
      return '/final-results';
    default:
      return '/team-setup';
  }
}
