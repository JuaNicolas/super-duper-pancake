import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { CharacterCard, Deck, GameState, Team, TeamScore } from '../models/game.models';
import { GAME_CARD_COUNT, ROUNDS, ROUND_RULES, TURN_DURATION_MS } from '../game-rules';
import { shuffleCards } from '../utils/shuffle-cards';
import { StorageService } from './storage.service';
import { TimerService } from './timer.service';
import { TurnSoundService } from './turn-sound.service';
import { validGameState } from './game-state.validation';
import { validDeck, validTeams } from './validation';
import { TranslationService } from '../i18n/translation.service';
import { AnalyticsConsentService } from './analytics-consent.service';

export const GAME_STORAGE_KEY = 'party-cards.game.v1';
export const COORDINATE_GAME_TABS = new InjectionToken<boolean>('Coordinate game tabs', {
  factory: () => false,
});

@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly translation = inject(TranslationService);
  private readonly storage = inject(StorageService);
  private readonly timer = inject(TimerService);
  private readonly turnSound = inject(TurnSoundService);
  private readonly analytics = inject(AnalyticsConsentService);
  private readonly coordinateTabs = inject(COORDINATE_GAME_TABS);
  private readonly destroyRef = inject(DestroyRef);
  private readonly stateValue = signal<GameState | null>(null);
  readonly state = this.stateValue.asReadonly();
  private readonly accessValue = signal<'waiting' | 'ready' | 'unavailable'>('waiting');
  readonly access = this.accessValue.asReadonly();
  private readonly invalidSaveValue = signal(false);
  readonly invalidSave = this.invalidSaveValue.asReadonly();
  private readonly clockRestartedValue = signal(false);
  readonly clockRestarted = this.clockRestartedValue.asReadonly();
  private releaseLock: (() => void) | null = null;
  private lockAbort: AbortController | null = null;
  private lockPending = false;
  private reacquire = false;
  private destroyed = false;
  private accessWaiters: (() => void)[] = [];
  private readonly timeUpValue = signal(false);
  readonly timeUp = this.timeUpValue.asReadonly();
  readonly currentCard = computed<CharacterCard | null>(() => {
    const state = this.state();
    return state?.deck.find((card) => card.id === state.currentCardId) ?? null;
  });
  readonly activeTeam = computed(() => {
    const state = this.state();
    return state?.teams[state.activeTeamIndex] ?? null;
  });
  readonly activePlayer = computed(() => {
    const state = this.state();
    return (
      state?.teams[state.activeTeamIndex]?.players[state.playerIndices[state.activeTeamIndex]] ??
      null
    );
  });
  readonly scores = computed<TeamScore[]>(() => {
    const state = this.state();
    if (!state) return [];
    const turns = state.turn ? [...state.turns, state.turn] : state.turns;
    return state.teams.map((team) => {
      const rounds = ROUNDS.map((round) =>
        turns
          .filter((turn) => turn.teamId === team.id && turn.round === round)
          .reduce((score, turn) => score + turn.correctCardIds.length, 0),
      );
      return {
        teamId: team.id,
        name: team.name,
        total: rounds.reduce((sum, score) => sum + score, 0),
        rounds,
      };
    });
  });
  readonly canPass = computed(() => {
    const state = this.state();
    return (
      !!state &&
      state.phase === 'playing' &&
      ROUND_RULES[state.round].canPass &&
      state.turn !== null &&
      this.timer.running() &&
      this.timer.remaining() > 0
    );
  });

  constructor() {
    if (!this.coordinateTabs) {
      this.restore();
      this.setAccess('ready');
      return;
    }
    const hide = () => {
      this.timer.stop();
      this.setAccess('waiting');
      this.lockAbort?.abort();
      this.releaseLock?.();
    };
    const show = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (this.lockPending) this.reacquire = true;
      else this.acquireLock();
    };
    globalThis.addEventListener('pagehide', hide);
    globalThis.addEventListener('pageshow', show);
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.lockAbort?.abort();
      this.releaseLock?.();
      globalThis.removeEventListener('pagehide', hide);
      globalThis.removeEventListener('pageshow', show);
    });
    this.acquireLock();
  }

  private acquireLock(): void {
    if (!globalThis.navigator?.locks) {
      this.setAccess('unavailable');
      return;
    }
    this.lockPending = true;
    const controller = new AbortController();
    this.lockAbort = controller;
    void navigator.locks
      .request('party-cards.game', { signal: controller.signal }, async () => {
        if (this.destroyed) return;
        this.restore();
        this.setAccess('ready');
        await new Promise<void>((resolve) => {
          this.releaseLock = resolve;
        });
        this.releaseLock = null;
      })
      .catch(() => {
        if (!controller.signal.aborted) this.setAccess('unavailable');
      })
      .finally(() => {
        this.lockAbort = null;
        this.lockPending = false;
        if (this.reacquire && !this.destroyed) {
          this.reacquire = false;
          this.acquireLock();
        }
      });
  }

  waitForAccess(): Promise<void> {
    if (this.access() !== 'waiting') return Promise.resolve();
    return new Promise((resolve) => this.accessWaiters.push(resolve));
  }

  private setAccess(access: 'waiting' | 'ready' | 'unavailable'): void {
    this.accessValue.set(access);
    if (access !== 'waiting') {
      for (const resolve of this.accessWaiters.splice(0)) resolve();
    }
  }

  private restore(): void {
    const saved = this.storage.read<unknown>(GAME_STORAGE_KEY);
    if (validGameState(saved)) {
      this.invalidSaveValue.set(false);
      let recovered = this.recoverClock(saved);
      if (!recovered) return;
      if (recovered.turn && recovered.turn.missedCardIds === undefined) {
        const oldTurn = recovered.turn;
        const eligible = recovered.remainingCardIds.find(
          (id) => !oldTurn.passedCardIds.includes(id),
        );
        recovered = {
          ...recovered,
          currentCardId: eligible ?? recovered.currentCardId,
          turn: { ...oldTurn, missedCardIds: [] },
        };
        if (!eligible) {
          this.finishTurn(recovered, Date.now() >= oldTurn.endsAt);
          return;
        }
        this.commit(recovered);
      }
      if (recovered.turn) this.resumeTimer(recovered.turn.id, recovered.turn.endsAt);
    } else {
      this.stateValue.set(null);
      this.invalidSaveValue.set(saved !== null || this.storage.has(GAME_STORAGE_KEY));
    }
  }

  private recoverClock(state: GameState, forceRestart = false): GameState | null {
    const now = Date.now();
    const lastEnd = state.turns.at(-1)?.endedAt ?? 0;
    const shift = Math.max(0, lastEnd - now);
    const restart = !!state.turn && (forceRestart || state.turn.startedAt > now);
    if (shift && state.turns[0].startedAt < shift) {
      this.invalidSaveValue.set(true);
      this.stateValue.set(null);
      return null;
    }
    const recovered =
      shift || restart
        ? {
            ...state,
            turns: state.turns.map((turn) => ({
              ...turn,
              startedAt: turn.startedAt - shift,
              endsAt: turn.endsAt - shift,
              endedAt: turn.endedAt! - shift,
            })),
            turn:
              state.turn && restart
                ? { ...state.turn, startedAt: now, endsAt: now + TURN_DURATION_MS }
                : state.turn,
          }
        : state;
    this.stateValue.set(recovered);
    if (shift || restart) this.storage.write(GAME_STORAGE_KEY, recovered);
    if (restart) this.clockRestartedValue.set(true);
    return recovered;
  }

  newGame(replaceInvalid = false): void {
    this.requireAccess();
    if (this.invalidSave() && !replaceInvalid) throw this.translation.error('errors.invalidSave');
    this.timer.stop();
    this.dismissTimeUp();
    this.dismissClockRestarted();
    this.invalidSaveValue.set(false);
    this.commit({
      phase: 'setup',
      teams: [],
      deck: [],
      remainingCardIds: [],
      currentCardId: null,
      lastDisplayedCardId: null,
      round: 1,
      activeTeamIndex: 0,
      playerIndices: [],
      turn: null,
      turns: [],
    });
    this.analytics.track('game_created');
  }

  setupTeams(teams: Team[]): void {
    this.requireAccess();
    const state = this.requireState();
    if (!['setup', 'deck-selection'].includes(state.phase))
      throw this.translation.error('errors.changeTeams');
    if (!validTeams(teams)) throw this.translation.error('errors.invalidTeams');
    this.commit({
      ...state,
      phase: 'deck-selection',
      teams: structuredClone(teams),
      playerIndices: teams.map(() => 0),
    });
    this.analytics.track('teams_configured');
  }

  startGame(deck: Deck): void {
    this.requireAccess();
    const state = this.requireState();
    if (state.phase !== 'deck-selection') throw this.translation.error('errors.setupFirst');
    if (!validDeck(deck) || deck.cards.length < GAME_CARD_COUNT)
      throw this.translation.error('errors.deckMinimum', { count: GAME_CARD_COUNT });
    const originalDeck = shuffleCards(structuredClone(deck.cards)).slice(0, GAME_CARD_COUNT);
    this.commit({
      ...state,
      phase: 'playing',
      deck: originalDeck,
      remainingCardIds: originalDeck.map((card) => card.id),
    });
    this.analytics.track('game_started');
  }

  startTurn(): void {
    this.requireAccess();
    const state = this.recoverClock(this.requireState());
    if (!state) return;
    if (state.turn) {
      this.expireIfNeeded();
      return;
    }
    if (state.phase !== 'playing') throw this.translation.error('errors.turnStart');
    const remainingCardIds = shuffleCards(state.remainingCardIds);
    if (remainingCardIds.length > 1 && remainingCardIds[0] === state.lastDisplayedCardId) {
      const other = 1 + Math.floor(Math.random() * (remainingCardIds.length - 1));
      [remainingCardIds[0], remainingCardIds[other]] = [
        remainingCardIds[other],
        remainingCardIds[0],
      ];
    }
    if (
      remainingCardIds.length > 1 &&
      remainingCardIds.every((id, index) => id === state.remainingCardIds[index]) &&
      (remainingCardIds.length > 2 || remainingCardIds[1] !== state.lastDisplayedCardId)
    ) {
      // Change an unchanged shuffle without moving the protected first card.
      const last = remainingCardIds.length - 1;
      [remainingCardIds[last - 1], remainingCardIds[last]] = [
        remainingCardIds[last],
        remainingCardIds[last - 1],
      ];
    }
    this.dismissTimeUp();
    const team = state.teams[state.activeTeamIndex];
    const startedAt = Date.now();
    const turn = {
      id: crypto.randomUUID(),
      teamId: team.id,
      playerId: team.players[state.playerIndices[state.activeTeamIndex]].id,
      round: state.round,
      correctCardIds: [],
      passedCardIds: [],
      missedCardIds: [],
      startedAt,
      endsAt: startedAt + TURN_DURATION_MS,
    };
    this.commit({ ...state, turn, remainingCardIds, currentCardId: remainingCardIds[0] });
    this.resumeTimer(turn.id, turn.endsAt);
    this.analytics.track('turn_started');
  }

  correct(): void {
    this.requireAccess();
    if (this.expireIfNeeded()) return;
    const state = this.requireActiveTurn();
    const id = state.currentCardId!;
    const remainingCardIds = state.remainingCardIds.filter((cardId) => cardId !== id);
    const currentCardId =
      remainingCardIds.find(
        (cardId) =>
          !state.turn!.passedCardIds.includes(cardId) &&
          !state.turn!.missedCardIds?.includes(cardId),
      ) ?? null;
    const next = {
      ...state,
      remainingCardIds,
      currentCardId,
      turn: { ...state.turn!, correctCardIds: [...state.turn!.correctCardIds, id] },
    };
    this.analytics.track('card_correct');
    if (!currentCardId) this.finishTurn(next);
    else this.commit(next);
  }

  pass(): void {
    this.setAside('passedCardIds');
  }

  miss(): void {
    this.setAside('missedCardIds');
  }

  private setAside(kind: 'passedCardIds' | 'missedCardIds'): void {
    this.requireAccess();
    if (this.expireIfNeeded()) return;
    const state = this.requireActiveTurn();
    if (!ROUND_RULES[state.round].canPass) throw this.translation.error('errors.pass');
    const id = state.currentCardId!;
    const turn = { ...state.turn!, [kind]: [...(state.turn![kind] ?? []), id] };
    const currentCardId = state.remainingCardIds.find(
      (cardId) => !turn.passedCardIds.includes(cardId) && !turn.missedCardIds?.includes(cardId),
    );
    const next = {
      ...state,
      currentCardId: currentCardId ?? id,
      turn,
    };
    this.analytics.track(kind === 'passedCardIds' ? 'card_passed' : 'card_missed');
    if (!currentCardId) this.finishTurn(next);
    else this.commit(next);
  }

  endTurn(): void {
    this.requireAccess();
    const state = this.requireState();
    if (!state.turn) return;
    if (this.expireIfNeeded()) return;
    this.finishTurn(state);
  }

  dismissTimeUp(): void {
    this.timeUpValue.set(false);
  }

  dismissClockRestarted(): void {
    this.clockRestartedValue.set(false);
  }

  nextRound(): void {
    this.requireAccess();
    const state = this.requireState();
    const nextRound = ROUND_RULES[state.round].nextRound;
    if (state.phase !== 'round-summary' || nextRound === null)
      throw this.translation.error('errors.nextRound');
    this.timer.stop();
    this.commit({
      ...state,
      phase: 'playing',
      round: nextRound,
      remainingCardIds: shuffleCards(state.deck.map((card) => card.id)),
      currentCardId: null,
    });
    this.analytics.track('round_started');
  }

  private resumeTimer(turnId: string, deadline: number): void {
    this.timer.start(
      deadline,
      () => {
        const state = this.state();
        if (state?.turn?.id === turnId) this.finishTurn(state, true);
      },
      () => {
        const state = this.state();
        if (state?.turn?.id !== turnId) return;
        const recovered = this.recoverClock(state, true);
        if (recovered?.turn) this.resumeTimer(turnId, recovered.turn.endsAt);
      },
    );
  }

  private expireIfNeeded(): boolean {
    const state = this.state();
    if (state?.turn && Date.now() >= state.turn.endsAt) {
      this.finishTurn(state, true);
      return true;
    }
    return false;
  }

  private finishTurn(state: GameState, timeExpired = false): void {
    const turn = state.turn!;
    this.timer.stop();
    const playerIndices = [...state.playerIndices];
    playerIndices[state.activeTeamIndex] =
      (playerIndices[state.activeTeamIndex] + 1) %
      state.teams[state.activeTeamIndex].players.length;
    this.commit({
      ...state,
      turn: null,
      currentCardId: null,
      lastDisplayedCardId: state.currentCardId ?? turn.correctCardIds.at(-1) ?? null,
      playerIndices,
      activeTeamIndex: (state.activeTeamIndex + 1) % state.teams.length,
      turns: [
        ...state.turns,
        { ...turn, endedAt: Math.max(turn.startedAt, Math.min(Date.now(), turn.endsAt)) },
      ],
      phase: state.remainingCardIds.length
        ? 'playing'
        : ROUND_RULES[state.round].nextRound === null
          ? 'finished'
          : 'round-summary',
    });
    this.analytics.track(timeExpired ? 'turn_expired' : 'turn_finished');
    if (!state.remainingCardIds.length) {
      this.analytics.track(
        ROUND_RULES[state.round].nextRound === null ? 'game_completed' : 'round_completed',
      );
    }
    if (timeExpired) {
      this.timeUpValue.set(true);
      this.turnSound.play();
    }
  }

  private requireState(): GameState {
    const state = this.state();
    if (!state) throw this.translation.error('errors.newGame');
    return state;
  }

  private requireAccess(): void {
    if (this.access() !== 'ready') throw this.translation.error('errors.gameLocked');
  }

  private requireActiveTurn(): GameState {
    const state = this.requireState();
    if (state.phase !== 'playing' || !state.turn || !state.currentCardId)
      throw this.translation.error('errors.activeTurn');
    return state;
  }

  private commit(state: GameState): void {
    this.stateValue.set(state);
    this.storage.write(GAME_STORAGE_KEY, state);
  }
}
