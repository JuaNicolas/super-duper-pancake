import { GameState, Turn } from '../models/game.models';
import { GAME_CARD_COUNT, isRound, ROUNDS, ROUND_RULES, TURN_DURATION_MS } from '../game-rules';
import { record, text, unique, validCards, validTeams } from './validation';

export function validGameState(value: unknown): value is GameState {
  if (
    !record(value) ||
    Object.keys(value).some(
      (key) =>
        ![
          'phase',
          'teams',
          'deck',
          'remainingCardIds',
          'currentCardId',
          'lastDisplayedCardId',
          'round',
          'activeTeamIndex',
          'playerIndices',
          'turn',
          'turns',
        ].includes(key),
    )
  )
    return false;
  if (
    !['setup', 'deck-selection', 'playing', 'round-summary', 'finished'].includes(
      value['phase'] as string,
    ) ||
    !isRound(value['round']) ||
    !Array.isArray(value['deck']) ||
    !Array.isArray(value['teams']) ||
    !Array.isArray(value['remainingCardIds']) ||
    !Array.isArray(value['playerIndices']) ||
    !Array.isArray(value['turns']) ||
    value['turns'].length > 20_000 ||
    !(value['currentCardId'] === null || text(value['currentCardId'])) ||
    !(
      value['lastDisplayedCardId'] === undefined ||
      value['lastDisplayedCardId'] === null ||
      text(value['lastDisplayedCardId'])
    ) ||
    !(value['turn'] === null || record(value['turn']))
  )
    return false;

  const state = value as unknown as GameState;
  if (state.phase === 'setup' || state.phase === 'deck-selection') {
    return (
      state.round === 1 &&
      state.activeTeamIndex === 0 &&
      state.deck.length === 0 &&
      state.remainingCardIds.length === 0 &&
      state.currentCardId === null &&
      state.lastDisplayedCardId == null &&
      state.turn === null &&
      state.turns.length === 0 &&
      (state.phase === 'setup'
        ? state.teams.length === 0 && state.playerIndices.length === 0
        : validTeams(state.teams) &&
          state.playerIndices.length === state.teams.length &&
          state.playerIndices.every((index) => index === 0))
    );
  }
  if (
    !validTeams(state.teams) ||
    !validCards(state.deck, GAME_CARD_COUNT, GAME_CARD_COUNT) ||
    !Number.isInteger(state.activeTeamIndex) ||
    state.activeTeamIndex < 0 ||
    state.activeTeamIndex >= state.teams.length ||
    state.playerIndices.length !== state.teams.length ||
    !state.playerIndices.every(
      (index, team) =>
        Number.isInteger(index) && index >= 0 && index < state.teams[team].players.length,
    ) ||
    !state.remainingCardIds.every((id) => text(id)) ||
    !unique(state.remainingCardIds)
  )
    return false;

  const deckIds = new Set(state.deck.map((card) => card.id));
  if (state.lastDisplayedCardId != null && !deckIds.has(state.lastDisplayedCardId)) return false;
  const scored = ROUNDS.map(() => new Set<string>());
  const rotations = state.teams.map(() => 0);
  const turnIds = new Set<string>();
  let previousRound = 1;
  let previousEnd = 0;

  const checkTurn = (raw: unknown, active: boolean, teamIndex: number): raw is Turn => {
    if (
      !record(raw) ||
      Object.keys(raw).some(
        (key) =>
          ![
            'id',
            'teamId',
            'playerId',
            'round',
            'correctCardIds',
            'passedCardIds',
            'missedCardIds',
            'startedAt',
            'endsAt',
            'endedAt',
          ].includes(key),
      ) ||
      !text(raw['id']) ||
      turnIds.has(raw['id']) ||
      !isRound(raw['round']) ||
      typeof raw['startedAt'] !== 'number' ||
      !Number.isSafeInteger(raw['startedAt']) ||
      raw['startedAt'] < previousEnd ||
      typeof raw['endsAt'] !== 'number' ||
      raw['endsAt'] !== raw['startedAt'] + TURN_DURATION_MS ||
      !Array.isArray(raw['correctCardIds']) ||
      !Array.isArray(raw['passedCardIds']) ||
      raw['correctCardIds'].length > GAME_CARD_COUNT ||
      raw['passedCardIds'].length > 10_000 ||
      !raw['correctCardIds'].every((id) => typeof id === 'string' && deckIds.has(id)) ||
      !raw['passedCardIds'].every((id) => typeof id === 'string' && deckIds.has(id)) ||
      !(
        raw['missedCardIds'] === undefined ||
        (Array.isArray(raw['missedCardIds']) &&
          raw['missedCardIds'].length <= GAME_CARD_COUNT &&
          raw['missedCardIds'].every((id) => typeof id === 'string' && deckIds.has(id)) &&
          unique(raw['missedCardIds']))
      ) ||
      !unique(raw['correctCardIds']) ||
      (!ROUND_RULES[raw['round']].canPass &&
        (raw['passedCardIds'].length > 0 ||
          (Array.isArray(raw['missedCardIds']) && raw['missedCardIds'].length > 0)))
    )
      return false;
    const turn = raw as unknown as Turn;
    const team = state.teams[teamIndex];
    if (
      turn.teamId !== team.id ||
      turn.playerId !== team.players[rotations[teamIndex] % team.players.length].id ||
      turn.round < previousRound ||
      turn.round > previousRound + 1 ||
      turn.round > state.round ||
      (turn.round > previousRound && scored[previousRound - 1].size !== GAME_CARD_COUNT)
    )
      return false;
    if (
      active
        ? turn.endedAt !== undefined
        : !Number.isSafeInteger(turn.endedAt) ||
          turn.endedAt! < turn.startedAt ||
          turn.endedAt! > turn.endsAt
    )
      return false;
    const roundScores = scored[turn.round - 1];
    if (
      roundScores.size === GAME_CARD_COUNT ||
      turn.correctCardIds.some((id) => roundScores.has(id)) ||
      turn.passedCardIds.some((id) => roundScores.has(id)) ||
      turn.missedCardIds?.some(
        (id) =>
          roundScores.has(id) ||
          turn.correctCardIds.includes(id) ||
          turn.passedCardIds.includes(id),
      )
    )
      return false;
    turn.correctCardIds.forEach((id) => roundScores.add(id));
    turnIds.add(turn.id);
    previousRound = turn.round;
    if (!active) {
      rotations[teamIndex]++;
      previousEnd = turn.endedAt!;
    }
    return true;
  };

  for (let index = 0; index < state.turns.length; index++) {
    if (!checkTurn(state.turns[index], false, index % state.teams.length)) return false;
  }
  if (
    state.activeTeamIndex !== state.turns.length % state.teams.length ||
    state.playerIndices.some(
      (index, team) => index !== rotations[team] % state.teams[team].players.length,
    )
  ) {
    return false;
  }
  if (state.turn !== null && !checkTurn(state.turn, true, state.activeTeamIndex)) return false;
  if (state.turn && state.turn.round !== state.round) return false;
  for (let round = 1; round < state.round; round++) {
    if (scored[round - 1].size !== GAME_CARD_COUNT) return false;
  }
  if (
    state.remainingCardIds.some((id) => !deckIds.has(id) || scored[state.round - 1].has(id)) ||
    state.remainingCardIds.length + scored[state.round - 1].size !== GAME_CARD_COUNT
  )
    return false;
  if (state.phase === 'playing') {
    const activeTurn = state.turn;
    const eligible = activeTurn
      ? state.remainingCardIds.find(
          (id) => !activeTurn.passedCardIds.includes(id) && !activeTurn.missedCardIds?.includes(id),
        )
      : undefined;
    return (
      state.remainingCardIds.length > 0 &&
      (activeTurn
        ? activeTurn.missedCardIds === undefined
          ? state.currentCardId === state.remainingCardIds[0]
          : state.currentCardId === eligible
        : state.currentCardId === null)
    );
  }
  return (
    state.turn === null &&
    state.currentCardId === null &&
    state.remainingCardIds.length === 0 &&
    (state.phase === 'round-summary'
      ? ROUND_RULES[state.round].nextRound !== null
      : ROUND_RULES[state.round].nextRound === null)
  );
}
