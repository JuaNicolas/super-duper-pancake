import type { Deck, GameState, Round, Team, Turn } from '../../src/app/core/models/game.models';
import { createDeck, createTeams } from '../../src/app/testing/game-fixtures';

export { createDeck, createTeams };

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

interface GameOptions {
  round?: Round;
  remaining?: number;
  teams?: Team[];
  deck?: Deck;
}

// Build a legal alternating history, including every card scored in previous rounds.
export function createGameState({
  round = 1,
  remaining = 50,
  teams = createTeams(),
  deck = createDeck(),
}: GameOptions = {}): GameState {
  if (deck.cards.length !== 50 || remaining < 1 || remaining > 50) {
    throw new Error('Game fixtures require exactly 50 cards and 1-50 remaining cards.');
  }
  const ids = deck.cards.map((card) => card.id);
  const turns: Turn[] = [];
  const rotations = [0, 0];
  const addTurn = (turnRound: Round, correctCardIds: string[]) => {
    const teamIndex = turns.length % 2;
    const team = teams[teamIndex];
    const startedAt = TEST_TIME - 600_000 + turns.length * 60_000;
    turns.push({
      id: `turn-${turns.length}`,
      teamId: team.id,
      playerId: team.players[rotations[teamIndex] % team.players.length].id,
      round: turnRound,
      correctCardIds,
      passedCardIds: [],
      startedAt,
      endsAt: startedAt + 60_000,
      endedAt: startedAt + 1000,
    });
    rotations[teamIndex]++;
  };
  for (const previous of [1, 2, 3] as const) {
    if (previous < round) addTurn(previous, [...ids]);
  }
  if (remaining < 50) addTurn(round, ids.slice(0, 50 - remaining));
  return {
    phase: 'playing',
    teams,
    deck: deck.cards,
    round,
    turns,
    remainingCardIds: ids.slice(50 - remaining),
    currentCardId: null,
    lastDisplayedCardId: turns.at(-1)?.correctCardIds.at(-1) ?? null,
    activeTeamIndex: turns.length % 2,
    playerIndices: rotations.map((count, index) => count % teams[index].players.length),
    turn: null,
  };
}
