import { Deck, Team } from '../core/models/game.models';
import { GameService } from '../core/services/game.service';

export const TEST_NOW = Date.UTC(2026, 0, 1, 12);

interface DeckOptions {
  id?: string;
  name?: string;
  cardNamePrefix?: string;
}

export function createDeck(
  cardCount = 50,
  { id = 'test-deck', name = 'Test deck', cardNamePrefix = 'Character' }: DeckOptions = {},
): Deck {
  return {
    id,
    name,
    cards: Array.from({ length: cardCount }, (_, index) => ({
      id: `card-${index}`,
      name: `${cardNamePrefix} ${index}`,
    })),
  };
}

export function createTeams(playerCounts: readonly number[] = [2, 2]): Team[] {
  return playerCounts.map((count, index) => {
    const id = String.fromCharCode(65 + index);
    return {
      id,
      name: `Team ${id}`,
      players: Array.from({ length: count }, (_, player) => ({
        id: `${id}${player + 1}`,
        name: `Player ${id}${player + 1}`,
      })),
    };
  });
}

export function prepareGame(game: GameService, deck = createDeck(), teams = createTeams()): void {
  game.newGame();
  game.setupTeams(teams);
  game.startGame(deck);
}

export function completeRound(game: GameService): void {
  game.startTurn();
  const remaining = game.state()!.remainingCardIds.length;
  for (let index = 0; index < remaining; index++) game.correct();
}
