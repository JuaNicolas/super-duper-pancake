import { CharacterCard, Deck, Team } from '../models/game.models';
import {
  MAX_PLAYER_COUNT,
  MAX_TEAM_COUNT,
  MIN_PLAYERS_PER_TEAM,
  MIN_TEAM_COUNT,
} from '../game-rules';

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function text(value: unknown, limit = 100): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

export function unique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

export function validCards(value: unknown, minimum = 1, maximum = 1000): value is CharacterCard[] {
  return (
    Array.isArray(value) &&
    value.length >= minimum &&
    value.length <= maximum &&
    value.every(
      (card) =>
        record(card) &&
        Object.keys(card).every((key) => ['id', 'name'].includes(key)) &&
        text(card['id']) &&
        text(card['name'], 120),
    ) &&
    unique(value.map((card) => card.id)) &&
    unique(value.map((card) => card.name.trim().toLocaleLowerCase()))
  );
}

export function validDeck(value: unknown): value is Deck {
  return (
    record(value) &&
    Object.keys(value).every((key) => ['id', 'name', 'cards', 'builtIn', 'origin'].includes(key)) &&
    text(value['id']) &&
    text(value['name'], 120) &&
    validCards(value['cards']) &&
    (value['builtIn'] === undefined || typeof value['builtIn'] === 'boolean') &&
    (value['origin'] === undefined || value['origin'] === 'import')
  );
}

export function validTeams(value: unknown): value is Team[] {
  if (!Array.isArray(value) || value.length < MIN_TEAM_COUNT || value.length > MAX_TEAM_COUNT)
    return false;
  if (
    !value.every(
      (team) =>
        record(team) &&
        Object.keys(team).every((key) => ['id', 'name', 'players'].includes(key)) &&
        text(team['id']) &&
        text(team['name'], 80) &&
        Array.isArray(team['players']) &&
        team['players'].length >= MIN_PLAYERS_PER_TEAM &&
        team['players'].length <= MAX_PLAYER_COUNT &&
        team['players'].every(
          (player) =>
            record(player) &&
            Object.keys(player).every((key) => ['id', 'name'].includes(key)) &&
            text(player['id']) &&
            text(player['name'], 80),
        ),
    )
  ) {
    return false;
  }
  const teams = value as Team[];
  const playerIds = teams.flatMap((team) => team.players.map((player) => player.id));
  return (
    unique(teams.map((team) => team.id)) &&
    unique(playerIds) &&
    playerIds.length <= MAX_PLAYER_COUNT
  );
}
