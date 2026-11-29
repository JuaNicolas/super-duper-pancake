import { Injectable, computed, inject, signal } from '@angular/core';
import { CharacterCard, Deck, GameState, Team, TeamScore } from '../models/game.models';
import { GAME_CARD_COUNT, ROUNDS, ROUND_RULES, TURN_DURATION_MS } from '../game-rules';
import { shuffleCards } from '../utils/shuffle-cards';
import { StorageService } from './storage.service';
import { TimerService } from './timer.service';
import { TurnSoundService } from './turn-sound.service';
import { validGameState } from './game-state.validation';
import { validDeck, validTeams } from './validation';
import { TranslationService } from '../i18n/translation.service';

export const GAME_STORAGE_KEY = 'party-cards.game.v1';

@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly translation = inject(TranslationService);
  private readonly storage = inject(StorageService);
  private readonly timer = inject(TimerService);
  private readonly turnSound = inject(TurnSoundService);
  private readonly stateValue = signal<GameState | null>(null);
  readonly state = this.stateValue.asReadonly();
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
    const saved = this.storage.read<unknown>(GAME_STORAGE_KEY);
    if (validGameState(saved)) {
      this.stateValue.set(saved);
      if (saved.turn) this.resumeTimer(saved.turn.id, saved.turn.endsAt);
    } else if (saved !== null) {
      this.storage.remove(GAME_STORAGE_KEY);
    }
  }

  newGame(): void {
    this.timer.stop();
    this.dismissTimeUp();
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
  }

  setupTeams(teams: Team[]): void {
    const state = this.requireState();
    if (!['setup', 'deck-selection'].includes(state.phase))
      throw this.translation.error('errors.changeTeams');
    if (!validTeams(teams)) throw this.translation.error('errors.invalidTeams');
    this.commit({
      ...state,
      phase: 'deck-selection',
      teams: structuredClone(teams),
      playerIndices: [0, 0],
    });
  }

  startGame(deck: Deck): void {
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
  }

  startTurn(): void {
    const state = this.requireState();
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
      startedAt,
      endsAt: startedAt + TURN_DURATION_MS,
    };
    this.commit({ ...state, turn, remainingCardIds, currentCardId: remainingCardIds[0] });
    this.resumeTimer(turn.id, turn.endsAt);
  }

  correct(): void {
    if (this.expireIfNeeded()) return;
    const state = this.requireActiveTurn();
    const id = state.currentCardId!;
    const remainingCardIds = state.remainingCardIds.filter((cardId) => cardId !== id);
    const next = {
      ...state,
      remainingCardIds,
      currentCardId: remainingCardIds[0] ?? null,
      turn: { ...state.turn!, correctCardIds: [...state.turn!.correctCardIds, id] },
    };
    if (remainingCardIds.length === 0) this.finishTurn(next);
    else this.commit(next);
  }

  pass(): void {
    if (this.expireIfNeeded()) return;
    const state = this.requireActiveTurn();
    if (!ROUND_RULES[state.round].canPass) throw this.translation.error('errors.pass');
    const id = state.currentCardId!;
    const remainingCardIds = [...state.remainingCardIds.filter((cardId) => cardId !== id), id];
    this.commit({
      ...state,
      remainingCardIds,
      currentCardId: remainingCardIds[0],
      turn: { ...state.turn!, passedCardIds: [...state.turn!.passedCardIds, id] },
    });
  }

  endTurn(): void {
    const state = this.requireState();
    if (!state.turn) return;
    if (this.expireIfNeeded()) return;
    this.finishTurn(state);
  }

  dismissTimeUp(): void {
    this.timeUpValue.set(false);
  }

  nextRound(): void {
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
  }

  private resumeTimer(turnId: string, deadline: number): void {
    this.timer.start(deadline, () => {
      const state = this.state();
      if (state?.turn?.id === turnId) this.finishTurn(state, true);
    });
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
      activeTeamIndex: (state.activeTeamIndex + 1) % 2,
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
