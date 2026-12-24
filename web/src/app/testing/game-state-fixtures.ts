import type { Deck, GameState, Round, Team, Turn } from '../core/models/game.models';
import { createDeck, createTeams, TEST_NOW } from './game-fixtures';

interface GameOptions {
  round?: Round;
  remaining?: number;
  teams?: Team[];
  deck?: Deck;
}

// Legal alternating history, including every card scored in previous rounds.
export function createGameState({
  round = 1,
  remaining = 50,
  teams = createTeams(),
  deck = createDeck(),
}: GameOptions = {}): GameState {
  if (deck.cards.length !== 50 || !Number.isInteger(remaining) || remaining < 0 || remaining > 50) {
    throw new Error('Game fixtures require exactly 50 cards and 0-50 remaining cards.');
  }
  const ids = deck.cards.map((card) => card.id);
  const turns: Turn[] = [];
  const rotations = teams.map(() => 0);
  const addTurn = (turnRound: Round, correctCardIds: string[]) => {
    const teamIndex = turns.length % teams.length;
    const team = teams[teamIndex];
    const startedAt = TEST_NOW - 600_000 + turns.length * 60_000;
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
    phase: remaining ? 'playing' : round === 3 ? 'finished' : 'round-summary',
    teams,
    deck: deck.cards,
    round,
    turns,
    remainingCardIds: ids.slice(50 - remaining),
    currentCardId: null,
    lastDisplayedCardId: turns.at(-1)?.correctCardIds.at(-1) ?? null,
    activeTeamIndex: turns.length % teams.length,
    playerIndices: rotations.map((count, index) => count % teams[index].players.length),
    turn: null,
  };
}
