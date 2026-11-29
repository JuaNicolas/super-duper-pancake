import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { GameService } from '../../core/services/game.service';
import { TimerService } from '../../core/services/timer.service';
import { TurnSoundService } from '../../core/services/turn-sound.service';
import { RoundSummary } from './round-summary';

describe('Round transition', () => {
  let game: GameService;
  let timer: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RoundSummary],
      providers: [provideRouter([])],
    });
    game = TestBed.inject(GameService);
    timer = TestBed.inject(TimerService);
    vi.spyOn(TestBed.inject(TurnSoundService), 'play').mockImplementation(() => {});
    game.newGame();
    game.setupTeams(
      ['A', 'B'].map((team) => ({
        id: team,
        name: `Team ${team}`,
        players: [1, 2].map((player) => ({
          id: `${team}${player}`,
          name: `Player ${team}${player}`,
        })),
      })),
    );
    game.startGame({
      id: 'test-deck',
      name: 'Test deck',
      cards: Array.from({ length: 50 }, (_, index) => ({
        id: `card-${index}`,
        name: `Character ${index}`,
      })),
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function completeRound(): void {
    game.startTurn();
    for (let index = 0; index < 30; index++) game.correct();
    game.endTurn();
    game.startTurn();
    for (let index = 0; index < 20; index++) game.correct();
  }

  it.each([1, 2])(
    'shows round %i results and the next rules, then resets the deck without starting a turn',
    (round) => {
      for (let index = 1; index <= round; index++) {
        completeRound();
        if (index < round) game.nextRound();
      }
      const state = game.state()!;
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(RoundSummary);
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('h1')!.textContent).toContain(`Round ${round} complete!`);
      expect(document.activeElement).toBe(element.querySelector('h1'));
      const cards = element.querySelectorAll('.team-card');
      expect(cards).toHaveLength(2);
      const stats = fixture.componentInstance.statistics();
      for (const [index, stat] of stats.entries()) {
        const guessedIds = state.turns
          .filter((turn) => turn.round === round && turn.teamId === stat.teamId)
          .flatMap((turn) => turn.correctCardIds);
        expect(stat.roundScore).toBe(index === 0 ? 30 : 20);
        expect(stat.total).toBe((index === 0 ? 30 : 20) * round);
        expect(stat.guessedCards.map((card) => card.id).sort()).toEqual(guessedIds.sort());
        expect(cards[index].querySelector('h2')!.textContent).toBe(stat.name);
        expect(cards[index].querySelector('.score-metrics')!.textContent).toContain(
          `${stat.roundScore} points`,
        );
        expect(cards[index].querySelector('.score-metrics')!.textContent).toContain(
          `${stat.total} points`,
        );
        expect(cards[index].querySelector('summary')!.textContent).toContain(
          `Cards guessed: ${guessedIds.length}`,
        );
        expect(Array.from(cards[index].querySelectorAll('li'), (item) => item.textContent)).toEqual(
          stat.guessedCards.map((card) => card.name),
        );
      }
      const next = element.querySelector('.next-round-card')!;
      expect(next.textContent).toContain(`Up next: Round ${round + 1}`);
      expect(next.querySelector('h2')!.textContent).toBe(
        round === 1 ? 'One word only' : 'Mime only',
      );
      expect(next.textContent).toContain(
        round === 1 ? "never the character's name or a part of it" : 'No speaking or sound effects',
      );
      const start = next.querySelector('button') as HTMLButtonElement;
      expect(start.textContent?.trim()).toBe('Start Next Round');
      vi.advanceTimersByTime(90_000);
      expect(timer.running()).toBe(false);
      expect(game.state()!.phase).toBe('round-summary');

      start.click();
      fixture.detectChanges();
      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/gameplay']);
      expect(game.state()!.round).toBe(round + 1);
      expect(game.state()!.phase).toBe('playing');
      expect(game.state()!.turn).toBeNull();
      expect(game.currentCard()).toBeNull();
      expect(timer.running()).toBe(false);
      expect([...game.state()!.remainingCardIds].sort()).toEqual(
        state.deck.map((card) => card.id).sort(),
      );
      expect(game.scores()).toEqual(
        stats.map(({ teamId, name, total, rounds }) => ({
          teamId,
          name,
          total,
          rounds,
        })),
      );
      expect(element.querySelector('.start-next-round')).toBeNull();
    },
  );

  it('shows an empty guessed-card list for a team that scored no points', () => {
    game.startTurn();
    for (let index = 0; index < 50; index++) game.correct();
    const fixture = TestBed.createComponent(RoundSummary);
    fixture.detectChanges();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.team-card');
    expect(cards[1].textContent).toContain('Team B');
    expect(cards[1].textContent).toContain('Cards guessed: 0');
    expect(cards[1].textContent).toContain('No cards guessed this round.');
    expect(cards[1].querySelector('ul')).toBeNull();
  });
});
