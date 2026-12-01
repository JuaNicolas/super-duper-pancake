export { createDeck, createTeams } from '../../src/app/testing/game-fixtures';
export { createGameState } from '../../src/app/testing/game-state-fixtures';

export const TEST_TIME = Date.UTC(2026, 0, 1, 12);
export const GAME_KEY = 'party-cards.game.v1';
export const DECKS_KEY = 'party-cards.decks.v1';
export const LANGUAGE_KEY = 'party-cards.language.v1';

export function createSetupData() {
  return {
    players: ['Alex', 'Blair', 'Casey', 'Drew'],
    teamNames: ['Comets', 'Meteors'] as const,
  };
}
