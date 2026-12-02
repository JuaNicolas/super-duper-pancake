import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { GameService } from '../../core/services/game.service';
import { TimerService } from '../../core/services/timer.service';
import { TurnSoundService } from '../../core/services/turn-sound.service';
import { RoundSummary } from './round-summary';
import { completeRound as finishRound, prepareGame, TEST_NOW } from '../../testing/game-fixtures';
import { provideTranslations } from '../../core/i18n/translation.service';

describe('Round transition', () => {
  let game: GameService;
  let timer: TimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(TEST_NOW);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RoundSummary],
      providers: [provideRouter([]), ...provideTranslations()],
    });
    game = TestBed.inject(GameService);
    timer = TestBed.inject(TimerService);
    vi.spyOn(TestBed.inject(TurnSoundService), 'play').mockImplementation(() => {});
    prepareGame(game);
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
        round === 1
          ? "Never say the character's name or a part of it"
          : 'No speaking or sound effects',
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
    finishRound(game);
    const fixture = TestBed.createComponent(RoundSummary);
    fixture.detectChanges();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.team-card');
    expect(cards[1].textContent).toContain('Team B');
    expect(cards[1].textContent).toContain('Cards guessed: 0');
    expect(cards[1].textContent).toContain('No cards guessed this round.');
    expect(cards[1].querySelector('ul')).toBeNull();
  });

  it('shows only current-round turns and passes while retaining cumulative points', () => {
    finishRound(game);
    game.nextRound();
    game.startTurn();
    const passed = game.currentCard()!.id;
    game.pass();
    const guessed = game.currentCard()!.id;
    game.correct();
    game.endTurn();

    finishRound(game);
    const fixture = TestBed.createComponent(RoundSummary);
    fixture.detectChanges();
    const stats = fixture.componentInstance.statistics();

    expect(stats.map(({ roundScore, turns, passes }) => [roundScore, turns, passes])).toEqual([
      [49, 1, 0],
      [1, 1, 1],
    ]);
    expect(stats.map((stat) => stat.total)).toEqual([99, 1]);
    expect(stats[1].guessedCards.map((card) => card.id)).toEqual([guessed]);
    expect(stats[0].guessedCards.map((card) => card.id)).toContain(passed);
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.team-card');
    expect(cards[1].textContent).toContain('1 turns played · 1 passes');
    expect(cards[1].querySelector('summary')!.textContent).toContain('Cards guessed: 1');
  });
});
