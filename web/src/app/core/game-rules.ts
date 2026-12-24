import { Round } from './models/game.models';
import type { TranslationKey } from './i18n/translation.service';

export const GAME_CARD_COUNT = 50;
export const TURN_DURATION_MS = 60_000;
export const TURN_DURATION_SECONDS = TURN_DURATION_MS / 1000;
export const ROUNDS = [1, 2, 3] as const;
export const MIN_TEAM_COUNT = 2;
export const MAX_TEAM_COUNT = 5;
export const MIN_PLAYERS_PER_TEAM = 2;
export const MAX_PLAYER_COUNT = 20;

interface RoundRules {
  readonly label: TranslationKey;
  readonly title: TranslationKey;
  readonly handoff: TranslationKey;
  readonly description: TranslationKey;
  readonly canPass: boolean;
  readonly nextRound: Round | null;
}

export const ROUND_RULES: Readonly<Record<Round, RoundRules>> = {
  1: {
    label: 'rounds.describe.label',
    title: 'rounds.describe.title',
    handoff: 'rounds.describe.handoff',
    description: 'rounds.describe.description',
    canPass: false,
    nextRound: 2,
  },
  2: {
    label: 'rounds.word.label',
    title: 'rounds.word.title',
    handoff: 'rounds.word.handoff',
    description: 'rounds.word.description',
    canPass: true,
    nextRound: 3,
  },
  3: {
    label: 'rounds.mime.label',
    title: 'rounds.mime.title',
    handoff: 'rounds.mime.handoff',
    description: 'rounds.mime.description',
    canPass: true,
    nextRound: null,
  },
};

export function isRound(value: unknown): value is Round {
  return ROUNDS.some((round) => round === value);
}
