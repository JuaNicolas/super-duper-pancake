import { TestBed } from '@angular/core/testing';
import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { vi } from 'vitest';
import { CharacterCard, Deck, GameState } from '../models/game.models';
import { GAME_STORAGE_KEY, GameService } from './game.service';
import { StorageService } from './storage.service';
import { TimerService } from './timer.service';
import { TurnSoundService } from './turn-sound.service';
import { AnalyticsConsentService } from './analytics-consent.service';
import { ROUND_RULES, TURN_DURATION_MS } from '../game-rules';
import { provideTranslations, TranslationService } from '../i18n/translation.service';
import {
  completeRound,
  createDeck,
  createTeams,
  prepareGame,
  TEST_NOW,
} from '../../testing/game-fixtures';

const teams = createTeams();
const deck = createDeck(60);

describe('GameService', () => {
  let game: GameService;
  let storage: StorageService;
  let timer: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(TEST_NOW);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
    storage = TestBed.inject(StorageService);
    timer = TestBed.inject(TimerService);
    game = TestBed.inject(GameService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    localStorage.clear();
    vi.useRealTimers();
  });

  function ready(sourceDeck: Deck = deck): void {
    prepareGame(game, sourceDeck, teams);
  }

  function reload(): GameService {
    return TestBed.runInInjectionContext(() => new GameService());
  }

  function finishRound(): void {
    completeRound(game);
  }

  it('tracks successful game actions and milestones without card or player data', () => {
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    expect(() => game.correct()).toThrow();
    expect(track).not.toHaveBeenCalled();

    ready();
    game.startTurn();
    game.correct();
    expect(() => game.pass()).toThrow();
    game.endTurn();
    expect(track.mock.calls.map(([event]) => event)).toEqual([
      'game_created',
      'teams_configured',
      'game_started',
      'turn_started',
      'card_correct',
      'turn_finished',
    ]);

    track.mockClear();
    finishRound();
    expect(track).toHaveBeenCalledWith('round_completed');
    game.nextRound();
    game.startTurn();
    game.pass();
    game.miss();
    expect(track).toHaveBeenCalledWith('round_started');
    expect(track).toHaveBeenCalledWith('card_passed');
    expect(track).toHaveBeenCalledWith('card_missed');
    vi.advanceTimersByTime(TURN_DURATION_MS);
    expect(track).toHaveBeenCalledWith('turn_expired');
    expect(track.mock.calls.every((args) => args.length === 1)).toBe(true);
  });

  it('distinguishes round and game completion', () => {
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    ready();
    for (let round = 0; round < 3; round++) {
      finishRound();
      if (round < 2) game.nextRound();
    }
    expect(track.mock.calls.filter(([event]) => event === 'round_completed')).toHaveLength(2);
    expect(track.mock.calls.filter(([event]) => event === 'game_completed')).toHaveLength(1);
  });

  describe('documented rule and recovery defects', () => {
    // Convert each expected failure to a normal test when its behavior is fixed or deliberately changed.
    it.each([2, 3] as const)('keeps a passed card out of the current turn in round %i', (round) => {
      ready();
      finishRound();
      game.nextRound();
      if (round === 3) {
        finishRound();
        game.nextRound();
      }
      game.startTurn();
      const passed = game.currentCard()!.id;
      game.pass();
      for (let index = 0; index < 49; index++) game.correct();

      expect(game.state()!.turn).toBeNull();
      expect(game.state()!.remainingCardIds).toEqual([passed]);
      expect(game.state()!.turns.at(-1)!.correctCardIds).not.toContain(passed);
    });

    it.each([
      { language: 'en', round: 2, pattern: /(?:one|single) (?:guess|answer)/i },
      { language: 'en', round: 3, pattern: /(?:one|single) (?:guess|answer)/i },
      { language: 'es', round: 2, pattern: /(?:una|un) (?:sola? )?(?:respuesta|intento)/i },
      { language: 'es', round: 3, pattern: /(?:una|un) (?:sola? )?(?:respuesta|intento)/i },
    ] as const)(
      'explains the single-guess rule in $language for round $round',
      ({ language, round, pattern }) => {
        const translation = TestBed.inject(TranslationService);
        translation.setLanguage(language);

        expect(translation.translate(ROUND_RULES[round].description)).toMatch(pattern);
      },
    );

    it.each(['pass', 'miss'] as const)(
      'ends the turn when its only card is set aside by %s',
      (action) => {
        ready();
        finishRound();
        game.nextRound();
        game.startTurn();
        for (let index = 0; index < 49; index++) game.correct();
        const lastCard = game.currentCard()!.id;

        game[action]();

        expect(game.state()!.turn).toBeNull();
        expect(game.state()!.remainingCardIds).toEqual([lastCard]);
        expect(game.activeTeam()!.id).toBe('A');
        expect(timer.running()).toBe(false);
      },
    );

    it.fails('continues the current card after a round-one timeout under official rules', () => {
      ready();
      game.startTurn();
      const unfinished = game.currentCard()!.id;
      vi.advanceTimersByTime(TURN_DURATION_MS);

      game.startTurn();

      expect(game.currentCard()!.id).toBe(unfinished);
    });

    it('restarts an active turn without losing progress after the device clock moves backwards', () => {
      ready();
      game.startTurn();
      game.correct();
      const saved = structuredClone(game.state());
      timer.stop();
      vi.setSystemTime(TEST_NOW - 1000);

      game = reload();

      expect(game.state()!.turn!.correctCardIds).toEqual(saved!.turn!.correctCardIds);
      expect(game.state()!.remainingCardIds).toEqual(saved!.remainingCardIds);
      expect(game.state()!.turn!.startedAt).toBe(Date.now());
      expect(game.state()!.turn!.endsAt).toBe(Date.now() + TURN_DURATION_MS);
      expect(timer.remaining()).toBe(60);
      expect(game.clockRestarted()).toBe(true);
      expect(storage.read(GAME_STORAGE_KEY)).toEqual(game.state());
    });

    it('restarts the timer when the clock moves backwards during live play', () => {
      ready();
      game.startTurn();
      game.correct();
      vi.advanceTimersByTime(10_000);
      vi.setSystemTime(TEST_NOW + 5000);
      vi.advanceTimersByTime(100);

      expect(game.clockRestarted()).toBe(true);
      expect(timer.remaining()).toBe(60);
      expect(game.scores()[0].total).toBe(1);
      expect(storage.read(GAME_STORAGE_KEY)).toEqual(game.state());
      timer.stop();
      expect(reload().state()).toEqual(game.state());
    });

    it('rebases completed turns when the clock moves backwards between turns', () => {
      ready();
      game.startTurn();
      game.correct();
      vi.advanceTimersByTime(10_000);
      game.endTurn();
      vi.setSystemTime(TEST_NOW + 5000);
      game.startTurn();
      const saved = structuredClone(game.state());
      timer.stop();

      expect(reload().state()).toEqual(saved);
      expect(game.scores()[0].total).toBe(1);
    });

    it.fails('does not overwrite a newer turn with stale state from another tab', () => {
      ready();
      game.startTurn();
      const otherTab = createEnvironmentInjector(
        [GameService, TimerService, StorageService],
        TestBed.inject(EnvironmentInjector),
      );
      try {
        const staleGame = otherTab.get(GameService);
        const firstCard = game.currentCard()!.id;
        game.correct();
        game.correct();
        const newer = structuredClone(game.state());

        staleGame.correct();

        expect(storage.read(GAME_STORAGE_KEY)).toEqual(newer);
        expect(game.state()!.turn!.correctCardIds[0]).toBe(firstCard);
      } finally {
        otherTab.destroy();
      }
    });
  });

  it('validates team count, minimum roster sizes and unique IDs, then requires 50 unique cards', () => {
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
    expect(() => game.setupTeams(createTeams([2, 2, 2, 2, 2, 2]))).toThrow();
    expect(() => game.setupTeams(createTeams([2, 2, 2, 2, 2, 2, 2]))).toThrow();
    game.setupTeams(createTeams([2, 3, 2]));
    expect(game.state()!.playerIndices).toEqual([0, 0, 0]);
    game.newGame();
    game.setupTeams(createTeams([10, 10]));
    expect(game.state()!.teams.flatMap((team) => team.players)).toHaveLength(20);
    expect(() => game.setupTeams(createTeams([10, 11]))).toThrow();
    expect(() => game.setupTeams(createTeams([17, 16]))).toThrow();
    game.newGame();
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

  it('alternates across five teams and rotates each clue-giver roster', () => {
    const fiveTeams = createTeams([2, 2, 2, 2, 3]);
    game.newGame();
    game.setupTeams(fiveTeams);
    game.startGame(deck);

    for (let index = 0; index < fiveTeams.length; index++) {
      expect(game.activeTeam()!.id).toBe(fiveTeams[index].id);
      expect(game.activePlayer()!.id).toBe(fiveTeams[index].players[0].id);
      game.startTurn();
      game.endTurn();
    }

    expect(game.activeTeam()!.id).toBe(fiveTeams[0].id);
    expect(game.activePlayer()!.id).toBe(fiveTeams[0].players[1].id);
    game = reload();
    expect(game.invalidSave()).toBe(false);
    expect(game.state()!.activeTeamIndex).toBe(0);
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
    expect(game.activeTeam()!.id).toBe('B');
    expect(game.activePlayer()!.id).toBe('B1');
    game.startTurn();
    expect(game.state()!.remainingCardIds).toContain(unsolved);
    expect(game.currentCard()!.id).toBe(game.state()!.remainingCardIds[0]);
    game.endTurn();
    expect(game.activePlayer()!.id).toBe('A2');
    game.startTurn();
    game.endTurn();
    expect(game.activePlayer()!.id).toBe('B2');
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
      expect(game.state()!.turn).toBeNull();
      expect(game.state()!.remainingCardIds).toEqual([passed]);
      expect(game.state()!.turns.at(-1)!.correctCardIds).toHaveLength(49);
      game.startTurn();
      expect(game.currentCard()!.id).toBe(passed);
      game.correct();
      expect(game.state()!.phase).toBe(round === 3 ? 'finished' : 'round-summary');
    },
  );

  it.each([2, 3] as const)(
    'sets wrong guesses aside without scoring until the next turn in round %i',
    (round) => {
      ready();
      finishRound();
      game.nextRound();
      if (round === 3) {
        finishRound();
        game.nextRound();
      }
      game.startTurn();
      const missed = game.currentCard()!.id;
      const score = game.scores().map((team) => team.total);
      game.miss();
      expect(game.state()!.turn!.missedCardIds).toEqual([missed]);
      expect(game.state()!.turn!.passedCardIds).toEqual([]);
      expect(game.scores().map((team) => team.total)).toEqual(score);
      expect(game.currentCard()!.id).not.toBe(missed);
      game = reload();
      expect(game.state()!.turn!.missedCardIds).toEqual([missed]);
      for (let index = 0; index < 49; index++) game.correct();
      expect(game.state()!.turn).toBeNull();
      expect(game.state()!.remainingCardIds).toEqual([missed]);
      game = reload();
      game.startTurn();
      expect(game.currentCard()!.id).toBe(missed);
      game.correct();
      expect(game.state()!.phase).toBe(round === 3 ? 'finished' : 'round-summary');
    },
  );

  it('rejects a wrong-guess action in round one without changing the turn', () => {
    ready();
    game.startTurn();
    const before = structuredClone(game.state());
    expect(() => game.miss()).toThrow();
    expect(game.state()).toEqual(before);
  });

  it('restores passed and missed cards after an early end or timeout without awarding points', () => {
    ready();
    finishRound();
    game.nextRound();
    game.startTurn();
    const passed = game.currentCard()!.id;
    game.pass();
    const missed = game.currentCard()!.id;
    game.miss();
    game.endTurn();
    expect(game.state()!.remainingCardIds).toEqual(expect.arrayContaining([passed, missed]));
    expect(game.state()!.turns.at(-1)!.correctCardIds).toEqual([]);
    game = reload();
    game.startTurn();
    const previousScores = game.scores().map((team) => team.total);
    const last = game.currentCard()!.id;
    vi.setSystemTime(game.state()!.turn!.endsAt);
    game.miss();
    expect(game.state()!.turn).toBeNull();
    expect(game.state()!.remainingCardIds).toContain(last);
    expect(game.state()!.turns.at(-1)!.missedCardIds).toEqual([]);
    expect(game.scores().map((team) => team.total)).toEqual(previousScores);
    expect(game.timeUp()).toBe(true);
  });

  it('migrates a legacy active turn without losing scores or allowing a passed card again', () => {
    ready();
    finishRound();
    game.nextRound();
    game.startTurn();
    game.correct();
    game.pass();
    const legacy = structuredClone(game.state()!);
    const passed = legacy.turn!.passedCardIds[0];
    legacy.turn!.passedCardIds.push(legacy.turn!.correctCardIds[0]);
    delete legacy.turn!.missedCardIds;
    legacy.currentCardId = legacy.remainingCardIds[0];
    expect(legacy.currentCardId).toBe(passed);
    storage.write(GAME_STORAGE_KEY, legacy);
    timer.stop();

    game = reload();

    expect(game.state()!.turn!.correctCardIds).toEqual(legacy.turn!.correctCardIds);
    expect(game.state()!.turn!.passedCardIds).toEqual(legacy.turn!.passedCardIds);
    expect(game.state()!.turn!.missedCardIds).toEqual([]);
    expect(game.currentCard()!.id).not.toBe(passed);
    expect(game.state()!.remainingCardIds).toEqual(legacy.remainingCardIds);
    expect(storage.read(GAME_STORAGE_KEY)).toEqual(game.state());
    expect(reload().state()).toEqual(game.state());
  });

  it('ends a migrated legacy turn if all remaining cards were already passed', () => {
    ready();
    finishRound();
    game.nextRound();
    game.startTurn();
    for (let index = 0; index < 49; index++) game.correct();
    const legacy = structuredClone(game.state()!);
    const last = legacy.currentCardId!;
    legacy.turn!.passedCardIds.push(last, last);
    delete legacy.turn!.missedCardIds;
    storage.write(GAME_STORAGE_KEY, legacy);
    timer.stop();

    game = reload();

    expect(game.state()!.turn).toBeNull();
    expect(game.state()!.remainingCardIds).toEqual([last]);
    expect(game.state()!.turns.at(-1)!.passedCardIds).toEqual([last, last]);
    expect(game.activeTeam()!.id).toBe('A');
    expect(timer.running()).toBe(false);
    expect(reload().state()).toEqual(game.state());
  });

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
    expect(game.activeTeam()!.id).toBe('B');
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
    expect(storage.read(GAME_STORAGE_KEY)).toEqual({ ...game.state(), lastDisplayedCardId: id });
  });

  it.each([
    {
      reason: 'a missing original card',
      corrupt: (state: GameState) => {
        state.deck.pop();
      },
    },
    {
      reason: 'duplicate remaining IDs',
      corrupt: (state: GameState) => {
        state.remainingCardIds.push(state.remainingCardIds[0]);
      },
    },
    {
      reason: 'an unknown current card',
      corrupt: (state: GameState) => {
        state.currentCardId = 'missing';
      },
    },
    {
      reason: 'an out-of-range clue giver',
      corrupt: (state: GameState) => {
        state.playerIndices[0] = 100;
      },
    },
    {
      reason: 'an incorrect turn duration',
      corrupt: (state: GameState) => {
        state.turn!.endsAt += 1;
      },
    },
    {
      reason: 'an unknown active team',
      corrupt: (state: GameState) => {
        state.turn!.teamId = 'missing';
      },
    },
    {
      reason: 'an unknown active player',
      corrupt: (state: GameState) => {
        state.turn!.playerId = 'missing';
      },
    },
    {
      reason: 'a scored card still in the deck',
      corrupt: (state: GameState) => {
        state.turn!.correctCardIds.push(state.remainingCardIds[0]);
      },
    },
    {
      reason: 'a pass in round one',
      corrupt: (state: GameState) => {
        state.turn!.passedCardIds.push(state.remainingCardIds[0]);
      },
    },
    {
      reason: 'a wrong guess in round one',
      corrupt: (state: GameState) => {
        state.turn!.missedCardIds = [state.remainingCardIds[0]];
      },
    },
    {
      reason: 'a finished phase with an active turn',
      corrupt: (state: GameState) => {
        state.phase = 'finished';
      },
    },
    {
      reason: 'a skipped round',
      corrupt: (state: GameState) => {
        state.round = 3;
      },
    },
    {
      reason: 'an active turn already marked as ended',
      corrupt: (state: GameState) => {
        state.turn!.endedAt = Date.now();
      },
    },
  ])('preserves inconsistent restored states for recovery: $reason', ({ corrupt }) => {
    ready();
    game.startTurn();
    const saved = structuredClone(game.state()!);
    corrupt(saved);
    storage.write(GAME_STORAGE_KEY, saved);
    timer.stop();
    expect(reload().state()).toBeNull();
    expect(storage.read(GAME_STORAGE_KEY)).toEqual(saved);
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
    saved.turns[0].playerId = 'A2';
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

  describe('command, score, and turn boundaries', () => {
    it('rejects an empty source deck without changing setup or persisted progress', () => {
      game.newGame();
      game.setupTeams(teams);
      const before = structuredClone(game.state());
      const saved = localStorage.getItem(GAME_STORAGE_KEY);

      expect(() => game.startGame(createDeck(0))).toThrow('at least 50 unique cards');

      expect(game.state()).toEqual(before);
      expect(localStorage.getItem(GAME_STORAGE_KEY)).toBe(saved);
      expect(timer.running()).toBe(false);
    });

    it.each(['startTurn', 'correct', 'pass', 'endTurn', 'nextRound'] as const)(
      'rejects %s before a game exists without creating progress',
      (command) => {
        expect(() => game[command]()).toThrow('Start a new game first.');

        expect(game.state()).toBeNull();
        expect(localStorage.getItem(GAME_STORAGE_KEY)).toBeNull();
        expect(timer.running()).toBe(false);
      },
    );

    it.each(['correct', 'pass'] as const)(
      'rejects %s during handoff without revealing or scoring a card',
      (command) => {
        ready();
        const before = structuredClone(game.state());

        expect(() => game[command]()).toThrow('Start a turn first.');

        expect(game.state()).toEqual(before);
        expect(game.currentCard()).toBeNull();
        expect(game.scores().map((score) => score.total)).toEqual([0, 0]);
      },
    );

    it('cannot replace teams or the deck while a game is in progress', () => {
      ready();
      const before = structuredClone(game.state());
      const saved = localStorage.getItem(GAME_STORAGE_KEY);

      expect(() => game.setupTeams(createTeams())).toThrow('Start a new game');
      expect(() => game.startGame(createDeck())).toThrow('Set up your teams first.');

      expect(game.state()).toEqual(before);
      expect(localStorage.getItem(GAME_STORAGE_KEY)).toBe(saved);
    });

    it('includes live points exactly once when turns move into history', () => {
      ready();
      game.startTurn();
      for (let index = 0; index < 3; index++) game.correct();
      expect(game.scores().map((score) => score.total)).toEqual([3, 0]);
      game.endTurn();
      game.startTurn();
      game.correct();
      game.correct();
      game.endTurn();
      game.startTurn();

      game.correct();
      expect(game.scores().map((score) => score.total)).toEqual([4, 2]);
      game.endTurn();
      game = reload();

      expect(game.scores().map((score) => score.rounds)).toEqual([
        [4, 0, 0],
        [2, 0, 0],
      ]);
      expect(game.scores().map((score) => score.total)).toEqual([4, 2]);
      expect(game.state()!.turns).toHaveLength(3);
      expect(game.state()!.turn).toBeNull();
    });

    it('wraps each clue-giver roster independently when team sizes differ', () => {
      prepareGame(game, deck, createTeams([3, 2]));
      const expectedTurns = [
        ['A', 'A1'],
        ['B', 'B1'],
        ['A', 'A2'],
        ['B', 'B2'],
        ['A', 'A3'],
        ['B', 'B1'],
        ['A', 'A1'],
      ];

      for (const [teamId, playerId] of expectedTurns) {
        game.startTurn();
        expect(game.state()!.turn).toMatchObject({ teamId, playerId });
        game.endTurn();
      }

      expect(game.activeTeam()!.id).toBe('B');
      expect(game.activePlayer()!.id).toBe('B2');
      expect(game.state()!.turns.map((turn) => [turn.teamId, turn.playerId])).toEqual(
        expectedTurns,
      );
      expect(game.scores().map((score) => score.total)).toEqual([0, 0]);
    });

    it.each([1, 2, 3])('does not award the last card at the deadline in round %i', (round) => {
      ready();
      for (let index = 1; index < round; index++) {
        finishRound();
        game.nextRound();
      }
      game.startTurn();
      for (let index = 0; index < 49; index++) game.correct();
      const lastCard = game.currentCard()!.id;
      const scores = game.scores();
      vi.setSystemTime(game.state()!.turn!.endsAt);

      game.correct();

      expect(game.state()!.phase).toBe('playing');
      expect(game.state()!.remainingCardIds).toEqual([lastCard]);
      expect(game.state()!.lastDisplayedCardId).toBe(lastCard);
      expect(game.scores()).toEqual(scores);
      expect(game.state()!.turns.at(-1)!.correctCardIds).not.toContain(lastCard);
      expect(timer.running()).toBe(false);

      game.startTurn();
      expect(game.currentCard()!.id).toBe(lastCard);
      game.correct();

      expect(game.state()!.phase).toBe(round === 3 ? 'finished' : 'round-summary');
      expect(game.state()!.turns.at(-1)!.correctCardIds).toEqual([lastCard]);
      expect(game.scores().reduce((sum, score) => sum + score.rounds[round - 1], 0)).toBe(50);
      expect(timer.running()).toBe(false);
    });

    it('ignores an expiry callback queued for a previous turn', () => {
      const start = vi.spyOn(timer, 'start');
      ready();
      game.startTurn();
      const oldExpiry = start.mock.calls[0][1];
      const oldDeadline = game.state()!.turn!.endsAt;
      game.correct();
      vi.advanceTimersByTime(5000);
      game.endTurn();
      game.startTurn();
      const current = structuredClone(game.state());
      const saved = localStorage.getItem(GAME_STORAGE_KEY);

      vi.setSystemTime(oldDeadline);
      oldExpiry();

      expect(game.state()).toEqual(current);
      expect(localStorage.getItem(GAME_STORAGE_KEY)).toBe(saved);
      expect(game.timeUp()).toBe(false);
      expect(timer.running()).toBe(true);
      expect(game.scores().map((score) => score.total)).toEqual([1, 0]);
    });

    it('cancels the old deadline and clears scores when starting a new game', () => {
      ready();
      game.startTurn();
      game.correct();

      game.newGame();
      vi.advanceTimersByTime(TURN_DURATION_MS + 1000);

      expect(game.state()).toMatchObject({
        phase: 'setup',
        teams: [],
        deck: [],
        remainingCardIds: [],
        currentCardId: null,
        lastDisplayedCardId: null,
        turn: null,
        turns: [],
      });
      expect(game.scores()).toEqual([]);
      expect(game.timeUp()).toBe(false);
      expect(timer.running()).toBe(false);
      expect(storage.read(GAME_STORAGE_KEY)).toEqual(game.state());
    });

    it('keeps scoring, rotation, and timeout handling usable when storage writes fail', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Storage full', 'QuotaExceededError');
      });

      ready();
      game.startTurn();
      game.correct();
      game.endTurn();
      game.startTurn();
      vi.advanceTimersByTime(TURN_DURATION_MS);

      expect(game.scores().map((score) => score.total)).toEqual([1, 0]);
      expect(game.activeTeam()!.id).toBe('A');
      expect(game.activePlayer()!.id).toBe('A2');
      expect(game.state()!.remainingCardIds).toHaveLength(49);
      expect(game.state()!.turns).toHaveLength(2);
      expect(game.timeUp()).toBe(true);
      expect(localStorage.getItem(GAME_STORAGE_KEY)).toBeNull();
    });
  });

  describe('recovery from corrupted history', () => {
    it.each([
      {
        reason: 'duplicate turn IDs',
        corrupt: (state: GameState) => {
          state.turn!.id = state.turns[0].id;
        },
      },
      {
        reason: 'overlapping turns',
        corrupt: (state: GameState) => {
          state.turns[1].startedAt = state.turns[0].endedAt! - 1;
          state.turns[1].endsAt = state.turns[1].startedAt + TURN_DURATION_MS;
        },
      },
      {
        reason: 'a team index inconsistent with history',
        corrupt: (state: GameState) => {
          state.activeTeamIndex = 1;
        },
      },
    ])('preserves $reason and requires confirmation before replacing it', ({ corrupt }) => {
      ready();
      for (let index = 0; index < 2; index++) {
        game.startTurn();
        game.correct();
        vi.advanceTimersByTime(1000);
        game.endTurn();
      }
      game.startTurn();
      const saved = structuredClone(game.state()!);
      corrupt(saved);
      storage.write(GAME_STORAGE_KEY, saved);
      timer.stop();

      game = reload();

      expect(game.state()).toBeNull();
      expect(storage.read(GAME_STORAGE_KEY)).toEqual(saved);
      expect(timer.running()).toBe(false);
      expect(game.invalidSave()).toBe(true);
      expect(() => game.newGame()).toThrow();
      game.newGame(true);
      ready();
      game.startTurn();
      expect(game.activePlayer()!.id).toBe('A1');
      expect(game.scores().map((score) => score.total)).toEqual([0, 0]);
    });

    it('overwrites malformed JSON when a clean game is created', () => {
      localStorage.setItem(GAME_STORAGE_KEY, '{broken');

      game = reload();
      expect(game.state()).toBeNull();
      expect(game.invalidSave()).toBe(true);
      expect(localStorage.getItem(GAME_STORAGE_KEY)).toBe('{broken');
      game.newGame(true);
      ready();

      expect(storage.read(GAME_STORAGE_KEY)).toEqual(game.state());
      expect(game.state()!.remainingCardIds).toHaveLength(50);
    });
  });
});
