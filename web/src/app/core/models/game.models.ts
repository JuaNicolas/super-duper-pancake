export interface Player {
  id: string;
  name: string;
}

export interface Team {
  id: string;
  name: string;
  players: Player[];
}

export interface CharacterCard {
  id: string;
  name: string;
}

export interface Deck {
  id: string;
  name: string;
  cards: CharacterCard[];
  builtIn?: boolean;
  origin?: 'import';
}

export type Round = 1 | 2 | 3;

export interface TeamScore {
  teamId: string;
  name: string;
  total: number;
  rounds: number[];
}

export interface Turn {
  id: string;
  teamId: string;
  playerId: string;
  round: Round;
  correctCardIds: string[];
  passedCardIds: string[];
  missedCardIds?: string[];
  startedAt: number;
  endsAt: number;
  endedAt?: number;
}

export interface GameState {
  phase: 'setup' | 'deck-selection' | 'playing' | 'round-summary' | 'finished';
  teams: Team[];
  // Original 50-card selection; each round tracks only its remaining IDs.
  deck: CharacterCard[];
  remainingCardIds: string[];
  currentCardId: string | null;
  lastDisplayedCardId?: string | null;
  round: Round;
  activeTeamIndex: number;
  playerIndices: number[];
  turn: Turn | null;
  turns: Turn[];
}
