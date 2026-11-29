import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CharacterCard, Deck, GameState, Team } from '../models/game.models';
import { GAME_STORAGE_KEY, GameService } from './game.service';
import { StorageService } from './storage.service';
import { TimerService } from './timer.service';
import { TurnSoundService } from './turn-sound.service';
import { TURN_DURATION_MS } from './game-state.validation';

const teams: Team[] = [
  {
    id: 'a',
    name: 'Team A',
    players: [
      { id: 'a1', name: 'Ada' },
      { id: 'a2', name: 'Alex' },
    ],
  },
  {
    id: 'b',
    name: 'Team B',
    players: [
      { id: 'b1', name: 'Ben' },
      { id: 'b2', name: 'Bea' },
    ],
  },
];
const deck: Deck = {
  id: 'test-deck',
  name: 'Test deck',
  cards: Array.from({ length: 60 }, (_, index) => ({
    id: `card-${index}`,
    name: `Character ${index}`,
  })),
};

describe('GameService', () => {
  let game: GameService;
  let storage: StorageService;
  let timer: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    localStorage.clear();
    TestBed.configureTestingModule({});
    storage = TestBed.inject(StorageService);
    timer = TestBed.inject(TimerService);
    game = TestBed.inject(GameService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function ready(sourceDeck: Deck = deck): void {
    game.newGame();
    game.setupTeams(teams);
    game.startGame(sourceDeck);
  }

  function reload(): GameService {
    return TestBed.runInInjectionContext(() => new GameService());
  }

  function finishRound(): void {
    game.startTurn();
    for (let index = 0; index < 50; index++) game.correct();
  }

  it('validates balanced, nonempty teams and requires 50 unique cards', () => {
    game.newGame();
    expect(() => game.setupTeams([])).toThrow();
    expect(() => game.setupTeams([{ ...teams[0], players: [] }, teams[1]])).toThrow();
    expect(() =>
      game.setupTeams([
        { ...teams[0], players: [teams[0].players[0]] },
        { ...teams[1], players: [teams[1].players[0]] },
      ]),
    ).toThrow();
    expect(() =>
      game.setupTeams([
        {
          ...teams[0],
          players: [...teams[0].players, { id: 'a3', name: 'Amy' }, { id: 'a4', name: 'Ari' }],
        },
        { ...teams[1], players: [teams[1].players[0]] },
      ]),
    ).toThrow();
    expect(() => game.setupTeams([teams[0], { ...teams[1], players: teams[0].players }])).toThrow();
    game.setupTeams(teams);
    expect(() => game.startGame({ ...deck, cards: deck.cards.slice(0, 49) })).toThrow();
    expect(() =>
      game.startGame({ ...deck, cards: [...deck.cards.slice(0, 49), deck.cards[0]] }),
    ).toThrow();
    game.startGame(deck);
    expect(game.state()!.deck).toHaveLength(50);
    expect(new Set(game.state()!.remainingCardIds).size).toBe(50);
    expect(game.currentCard()).toBeNull();
  });

  it('retains unsolved cards and alternates teams and rotates clue givers', () => {
    ready();
    game.startTurn();
    const solved = game.currentCard()!.id;
    game.correct();
    const unsolved = game.currentCard()!.id;
    expect(() => game.pass()).toThrow('Passing');
    game.endTurn();
    expect(game.state()!.remainingCardIds).toHaveLength(49);
    expect(game.state()!.remainingCardIds).not.toContain(solved);
    expect(game.state()!.remainingCardIds).toContain(unsolved);
    expect(game.activeTeam()!.id).toBe('b');
    expect(game.activePlayer()!.id).toBe('b1');
    game.startTurn();
    expect(game.state()!.remainingCardIds).toContain(unsolved);
    expect(game.currentCard()!.id).toBe(game.state()!.remainingCardIds[0]);
    game.endTurn();
    expect(game.activePlayer()!.id).toBe('a2');
    game.startTurn();
    game.endTurn();
    expect(game.activePlayer()!.id).toBe('b2');
    expect(game.scores().map((score) => score.total)).toEqual([1, 0]);
  });

  describe.each([1, 2, 3])('turn shuffling in round %i', (round) => {
    it.each([50, 40, 9, 3, 2])(
      'shuffles only the %i remaining cards at every turn start',
      (remainingCount) => {
        ready();
        for (let index = 1; index < round; index++) {
          finishRound();
          game.nextRound();
        }
        const fixedDeck = game.state()!.deck;
        expect(game.state()!.remainingCardIds).toHaveLength(50);
        const random = vi.spyOn(Math, 'random').mockReturnValue(0);
        game.startTurn();
        const solved: string[] = [];
        for (let index = 0; index < 50 - remainingCount; index++) {
          solved.push(game.currentCard()!.id);
          game.correct();
        }
        game.endTurn();
        expect(game.state()!.lastDisplayedCardId).toBe(game.state()!.remainingCardIds[0]);
        game = reload();
        const scores = game.scores();
        for (let index = 0; index < 3; index++) {
          const before = [...game.state()!.remainingCardIds];
          expect(before).toHaveLength(remainingCount);
          // Leave the previously visible card first in the Fisher-Yates result.
          random.mockReturnValue(0.999).mockReturnValueOnce(1.5 / remainingCount);
          game.startTurn();
          const after = game.state()!.remainingCardIds;
          expect(after).toHaveLength(remainingCount);
          expect(after).not.toEqual(before);
          expect([...after].sort()).toEqual([...before].sort());
          expect(after.some((id) => solved.includes(id))).toBe(false);
          expect(game.currentCard()!.id).toBe(after[0]);
          expect(game.currentCard()!.id).not.toBe(game.state()!.lastDisplayedCardId);
          expect(game.state()!.deck).toEqual(fixedDeck);
          expect(game.scores()).toEqual(scores);
          expect(storage.read<GameState>(GAME_STORAGE_KEY)).toEqual(game.state());
          game.endTurn();
        }
        game.startTurn();
        for (let index = 0; index < remainingCount; index++) game.correct();
        expect(game.state()!.phase).toBe(round === 3 ? 'finished' : 'round-summary');
        expect(game.state()!.remainingCardIds).toEqual([]);
        expect(game.state()!.turns.at(-1)!.correctCardIds).toHaveLength(remainingCount);
      },
    );
  });

  it('changes two-card order even when Fisher-Yates returns the original order', () => {
    ready();
    game.startTurn();
    for (let index = 0; index < 48; index++) game.correct();
    game.endTurn();
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const before = [...game.state()!.remainingCardIds];
    game.startTurn();
    expect(game.state()!.remainingCardIds).toEqual([...before].reverse());
    game.endTurn();
    game.startTurn();
    expect(game.state()!.remainingCardIds).toEqual(before);
    game.correct();
    game.endTurn();
    const only = game.state()!.remainingCardIds[0];
    expect(game.state()!.lastDisplayedCardId).toBe(only);
    game.startTurn();
    expect(game.state()!.remainingCardIds).toEqual([only]);
    expect(game.currentCard()!.id).toBe(only);
    game.correct();
    expect(game.state()!.phase).toBe('round-summary');
  });

  it.each([2, 3])('remembers the last guessed card across the start of round %i', (round) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    ready();
    for (let index = 1; index < round - 1; index++) {
      finishRound();
      game.nextRound();
    }
    game.startTurn();
    for (let index = 0; index < 49; index++) game.correct();
    const visible = game.currentCard()!.id;
    game.correct();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
    game = reload();
    game.nextRound();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
    const before = [...game.state()!.remainingCardIds];
    const position = before.indexOf(visible);
    const random = vi.spyOn(Math, 'random');
    for (let index = before.length - 1; index > 0; index--) {
      random.mockReturnValueOnce(index === position ? 0 : 0.999);
    }
    // Make the protection swap undo the shuffle, exercising the order-change fallback.
    random.mockReturnValueOnce((position - 0.5) / (before.length - 1));
    game.startTurn();
    expect(game.currentCard()!.id).not.toBe(visible);
    expect(game.state()!.remainingCardIds).not.toEqual(before);
    expect([...game.state()!.remainingCardIds].sort()).toEqual([...before].sort());
    game.newGame();
    expect(game.state()!.lastDisplayedCardId).toBeNull();
  });

  it('protects the card displayed after a pass, not the passed card', () => {
    ready();
    finishRound();
    game.nextRound();
    game.startTurn();
    const passed = game.currentCard()!.id;
    game.pass();
    const visible = game.currentCard()!.id;
    game.endTurn();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
    vi.spyOn(Math, 'random')
      .mockReturnValue(0.999)
      .mockReturnValueOnce(1.5 / 50);
    game.startTurn();
    expect(game.currentCard()!.id).not.toBe(visible);
    expect(game.state()!.remainingCardIds).toContain(visible);
    expect(game.state()!.remainingCardIds).toContain(passed);
    expect(game.state()!.turns.at(-1)!.passedCardIds).toEqual([passed]);
  });

  it('uses exactly the same 50 cards for all rounds and scores once per round', () => {
    const sound = vi.spyOn(TestBed.inject(TurnSoundService), 'play');
    ready();
    const originalDeck = structuredClone(game.state()!.deck);
    const fixed = game
      .state()!
      .deck.map((card) => card.id)
      .sort();
    finishRound();
    expect([...game.state()!.turns.at(-1)!.correctCardIds].sort()).toEqual(fixed);
    expect(game.state()!.deck).toEqual(originalDeck);
    expect(game.state()!.phase).toBe('round-summary');
    expect(timer.running()).toBe(false);
    expect(game.scores()[0].rounds).toEqual([50, 0, 0]);
    game = reload();
    expect(game.state()!.phase).toBe('round-summary');
    expect(game.state()!.deck).toEqual(originalDeck);
    game.nextRound();
    expect([...game.state()!.remainingCardIds].sort()).toEqual(fixed);
    expect(() => game.nextRound()).toThrow();
    finishRound();
    expect([...game.state()!.turns.at(-1)!.correctCardIds].sort()).toEqual(fixed);
    expect(game.state()!.deck).toEqual(originalDeck);
    expect(game.scores()[1].rounds).toEqual([0, 50, 0]);
    game = reload();
    game.nextRound();
    expect([...game.state()!.remainingCardIds].sort()).toEqual(fixed);
    finishRound();
    expect([...game.state()!.turns.at(-1)!.correctCardIds].sort()).toEqual(fixed);
    expect(game.state()!.deck).toEqual(originalDeck);
    expect(game.state()!.phase).toBe('finished');
    expect(game.scores().map((score) => score.total)).toEqual([100, 50]);
    expect(timer.running()).toBe(false);
    expect(() => game.startTurn()).toThrow();
    expect(() => game.nextRound()).toThrow();
    expect(reload().state()!.phase).toBe('finished');
    expect(sound).not.toHaveBeenCalled();
  });

  it('keeps the original selection across all rounds when the source deck is edited', () => {
    const sourceDeck = structuredClone(deck);
    ready(sourceDeck);
    const originalDeck = structuredClone(game.state()!.deck);
    const originalIds = originalDeck.map((card) => card.id).sort();
    for (const card of sourceDeck.cards) {
      card.id = `replacement-${card.id}`;
      card.name = `Edited ${card.name}`;
    }
    sourceDeck.cards.push({ id: 'new-card', name: 'New character' });

    for (let round = 1; round <= 3; round++) {
      expect(game.state()!.round).toBe(round);
      expect(game.state()!.deck).toEqual(originalDeck);
      expect([...game.state()!.remainingCardIds].sort()).toEqual(originalIds);
      game.startTurn();
      const displayed: CharacterCard[] = [];
      for (let index = 0; index < 50; index++) {
        displayed.push(game.currentCard()!);
        game.correct();
      }
      expect(displayed.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
        [...originalDeck].sort((a, b) => a.id.localeCompare(b.id)),
      );
      game = reload();
      expect(game.state()!.deck).toEqual(originalDeck);
      if (round < 3) game.nextRound();
    }
  });

  it.each([2, 3])(
    'passing in round %i keeps a card without points and avoids immediate repeats',
    (round) => {
      ready();
      finishRound();
      game.nextRound();
      if (round === 3) {
        finishRound();
        game.nextRound();
      }
      game.startTurn();
      expect(game.canPass()).toBe(true);
      const passed = game.currentCard()!.id;
      const before = game.scores().map((score) => score.total);
      game.pass();
      expect(game.currentCard()!.id).not.toBe(passed);
      expect(game.state()!.remainingCardIds).toContain(passed);
      expect(game.state()!.turn!.passedCardIds).toEqual([passed]);
      expect(game.scores().map((score) => score.total)).toEqual(before);
      for (let index = 0; index < 49; index++) game.correct();
      expect(game.currentCard()!.id).toBe(passed);
      game.pass();
      expect(game.currentCard()!.id).toBe(passed);
      game.correct();
      expect(game.state()!.turn).toBeNull();
      expect(game.state()!.lastDisplayedCardId).toBe(passed);
      expect(game.state()!.turns.at(-1)!.correctCardIds).toHaveLength(50);
    },
  );

  it('does not reset a turn through repeated start calls and rejects expired guesses before timer ticks', () => {
    const sound = vi.spyOn(TestBed.inject(TurnSoundService), 'play');
    ready();
    game.startTurn();
    const order = [...game.state()!.remainingCardIds];
    const currentCardId = game.currentCard()!.id;
    const deadline = game.state()!.turn!.endsAt;
    vi.setSystemTime(Date.now() + 20_000);
    game.startTurn();
    expect(game.state()!.turn!.endsAt).toBe(deadline);
    expect(game.state()!.remainingCardIds).toEqual(order);
    expect(game.currentCard()!.id).toBe(currentCardId);
    vi.setSystemTime(deadline);
    game.correct();
    expect(game.state()!.turn).toBeNull();
    expect(game.state()!.lastDisplayedCardId).toBe(currentCardId);
    expect(game.timeUp()).toBe(true);
    expect(sound).toHaveBeenCalledOnce();
    expect(game.scores().map((score) => score.total)).toEqual([0, 0]);
    expect(game.state()!.turns).toHaveLength(1);
    expect(timer.running()).toBe(false);
    game.endTurn();
    expect(game.state()!.turns).toHaveLength(1);
  });

  it('expires pass actions too and automatically ends a running turn', () => {
    ready();
    game.startTurn();
    const visible = game.currentCard()!.id;
    vi.advanceTimersByTime(60_000);
    expect(game.state()!.turn).toBeNull();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
    expect(game.timeUp()).toBe(true);
    game.startTurn();
    expect(game.currentCard()!.id).not.toBe(visible);
    finishRound();
    game.nextRound();
    game.startTurn();
    vi.setSystemTime(game.state()!.turn!.endsAt);
    game.pass();
    expect(game.state()!.turn).toBeNull();
    expect(game.timeUp()).toBe(true);
    expect(game.state()!.turns.at(-1)!.passedCardIds).toEqual([]);
  });

  it('only alerts on timeout and clears the alert when dismissed or a new turn or game starts', () => {
    const sound = vi.spyOn(TestBed.inject(TurnSoundService), 'play');
    ready();
    game.startTurn();
    game.endTurn();
    expect(game.timeUp()).toBe(false);
    expect(sound).not.toHaveBeenCalled();
    game.startTurn();
    vi.advanceTimersByTime(TURN_DURATION_MS);
    expect(game.timeUp()).toBe(true);
    expect(sound).toHaveBeenCalledTimes(1);
    game.dismissTimeUp();
    expect(game.timeUp()).toBe(false);
    game.startTurn();
    vi.setSystemTime(game.state()!.turn!.endsAt);
    game.endTurn();
    expect(game.timeUp()).toBe(true);
    expect(sound).toHaveBeenCalledTimes(2);
    game.startTurn();
    expect(game.timeUp()).toBe(false);
    vi.advanceTimersByTime(TURN_DURATION_MS);
    expect(game.timeUp()).toBe(true);
    expect(sound).toHaveBeenCalledTimes(3);
    game.newGame();
    expect(game.timeUp()).toBe(false);
  });

  it('persists each mutation and resumes the original deadline across reloads', () => {
    const write = vi.spyOn(storage, 'write');
    ready();
    expect(write).toHaveBeenCalledTimes(3);
    game.startTurn();
    game.correct();
    const deadline = game.state()!.turn!.endsAt;
    const order = [...game.state()!.remainingCardIds];
    const currentCardId = game.currentCard()!.id;
    vi.advanceTimersByTime(25_000);
    game = reload();
    expect(timer.remaining()).toBe(35);
    expect(game.state()!.turn!.endsAt).toBe(deadline);
    expect(game.state()!.remainingCardIds).toEqual(order);
    expect(game.currentCard()!.id).toBe(currentCardId);
    expect(game.scores()[0].total).toBe(1);
    vi.advanceTimersByTime(35_000);
    expect(game.state()!.turn).toBeNull();
    expect(storage.read<GameState>(GAME_STORAGE_KEY)).toEqual(game.state());
    expect(write).toHaveBeenCalledTimes(6);
  });

  it('immediately closes an already-expired restored turn without awarding points', () => {
    const sound = vi.spyOn(TestBed.inject(TurnSoundService), 'play');
    ready();
    game.startTurn();
    const visible = game.currentCard()!.id;
    const deadline = game.state()!.turn!.endsAt;
    timer.stop();
    vi.setSystemTime(deadline + 30_000);
    game = reload();
    expect(game.state()!.turn).toBeNull();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
    expect(game.timeUp()).toBe(true);
    expect(sound).toHaveBeenCalledOnce();
    expect(game.state()!.turns[0].endedAt).toBe(deadline);
    expect(game.activeTeam()!.id).toBe('b');
    expect(timer.running()).toBe(false);
  });

  it('restores older saved games without last-displayed-card tracking', () => {
    ready();
    game.startTurn();
    const saved = structuredClone(game.state()!);
    delete saved.lastDisplayedCardId;
    storage.write(GAME_STORAGE_KEY, saved);
    timer.stop();
    game = reload();
    expect(game.state()).toEqual(saved);
    const visible = game.currentCard()!.id;
    game.endTurn();
    expect(game.state()!.lastDisplayedCardId).toBe(visible);
  });

  it.each(['missing', 42])('rejects invalid last-displayed-card IDs: %j', (id) => {
    ready();
    storage.write(GAME_STORAGE_KEY, { ...game.state(), lastDisplayedCardId: id });
    expect(reload().state()).toBeNull();
    expect(storage.read(GAME_STORAGE_KEY)).toBeNull();
  });

  it.each([
    (state: GameState) => {
      state.deck.pop();
    },
    (state: GameState) => {
      state.remainingCardIds.push(state.remainingCardIds[0]);
    },
    (state: GameState) => {
      state.currentCardId = 'missing';
    },
    (state: GameState) => {
      state.playerIndices[0] = 100;
    },
    (state: GameState) => {
      state.turn!.endsAt += 1;
    },
    (state: GameState) => {
      state.turn!.teamId = 'missing';
    },
    (state: GameState) => {
      state.turn!.playerId = 'missing';
    },
    (state: GameState) => {
      state.turn!.correctCardIds.push(state.remainingCardIds[0]);
    },
    (state: GameState) => {
      state.turn!.passedCardIds.push(state.remainingCardIds[0]);
    },
    (state: GameState) => {
      state.phase = 'finished';
    },
    (state: GameState) => {
      state.round = 3;
    },
    (state: GameState) => {
      state.turn!.endedAt = Date.now();
    },
  ])('discards inconsistent restored states (%#)', (corrupt) => {
    ready();
    game.startTurn();
    const saved = structuredClone(game.state()!);
    corrupt(saved);
    storage.write(GAME_STORAGE_KEY, saved);
    timer.stop();
    expect(reload().state()).toBeNull();
    expect(storage.read(GAME_STORAGE_KEY)).toBeNull();
  });

  it('rejects duplicate scoring and invalid history rotations on restore', () => {
    ready();
    game.startTurn();
    game.correct();
    game.endTurn();
    game.startTurn();
    const saved = structuredClone(game.state()!);
    saved.turn!.correctCardIds = [...saved.turns[0].correctCardIds];
    storage.write(GAME_STORAGE_KEY, saved);
    timer.stop();
    expect(reload().state()).toBeNull();
    saved.turn!.correctCardIds = [];
    saved.turns[0].playerId = 'a2';
    storage.write(GAME_STORAGE_KEY, saved);
    expect(reload().state()).toBeNull();
  });

  it.each([null, [], {}, { phase: 'playing' }, { phase: '__proto__' }])(
    'rejects malformed records: %j',
    (value) => {
      storage.write(GAME_STORAGE_KEY, value);
      expect(reload().state()).toBeNull();
    },
  );
});
