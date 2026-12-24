import { validGameState } from '../core/services/game-state.validation';
import { createTeams } from './game-fixtures';
import { createGameState } from './game-state-fixtures';

describe('saved-game factories', () => {
  it.each([1, 2, 3] as const)(
    'builds restorable playing and completed states for round %i',
    (round) => {
      const playing = createGameState({ round });
      const complete = createGameState({ round, remaining: 0 });
      expect(validGameState(playing)).toBe(true);
      expect(validGameState(complete)).toBe(true);
      expect(complete.phase).toBe(round === 3 ? 'finished' : 'round-summary');
      expect(complete.turns.flatMap((turn) => turn.correctCardIds)).toHaveLength(round * 50);
    },
  );

  it('rejects fractional remaining counts rather than creating inconsistent history', () => {
    expect(() => createGameState({ remaining: 2.5 })).toThrow('0-50 remaining cards');
  });

  it('builds restorable state with five teams and round-robin history', () => {
    const state = createGameState({
      round: 2,
      remaining: 49,
      teams: createTeams([2, 2, 2, 2, 2]),
    });

    expect(validGameState(state)).toBe(true);
    expect(state.activeTeamIndex).toBe(2);
  });
});
