import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameService } from '../../core/services/game.service';
import { TimerService } from '../../core/services/timer.service';
import { TurnSoundService } from '../../core/services/turn-sound.service';
import { prepareGame, TEST_NOW } from '../../testing/game-fixtures';
import { FinalResults } from './final-results';
import { provideTranslations } from '../../core/i18n/translation.service';

describe('FinalResults', () => {
  let game: GameService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(TEST_NOW);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [FinalResults],
      providers: [provideRouter([]), ...provideTranslations()],
    });
    game = TestBed.inject(GameService);
    vi.spyOn(TestBed.inject(TurnSoundService), 'play').mockImplementation(() => {});
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function finishGame(firstTeamPoints: number): void {
    prepareGame(game);
    for (let round = 1; round <= 3; round++) {
      game.startTurn();
      for (let card = 0; card < firstTeamPoints; card++) game.correct();
      game.endTurn();
      game.startTurn();
      for (let card = firstTeamPoints; card < 50; card++) game.correct();
      if (round < 3) game.nextRound();
    }
  }

  it.each([
    { points: 30, winner: 'Team A wins!' },
    { points: 20, winner: 'Team B wins!' },
    { points: 25, winner: "It's a tie!" },
  ])('renders $winner with all three rounds of scores', ({ points, winner }) => {
    finishGame(points);

    const fixture = TestBed.createComponent(FinalResults);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(game.state()!.phase).toBe('finished');
    expect(element.querySelector('h1')!.textContent).toBe(winner);
    expect(element.querySelector('.eyebrow')!.textContent).toContain('150 points awarded');
    const rows = element.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    for (const [index, row] of Array.from(rows).entries()) {
      const perRound = index === 0 ? points : 50 - points;
      expect(row.querySelector('th')!.textContent).toBe(index === 0 ? 'Team A' : 'Team B');
      expect(Array.from(row.querySelectorAll('td'), (cell) => Number(cell.textContent))).toEqual([
        perRound,
        perRound,
        perRound,
        perRound * 3,
      ]);
    }
  });

  it('renders safely without saved results and derives the total rather than assuming 150', () => {
    const fixture = TestBed.createComponent(FinalResults);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')!.textContent).toBe("It's a tie!");
    expect(element.querySelector('.eyebrow')!.textContent).toContain('0 points awarded');
    expect(element.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('starts a clean setup when Play again is clicked', () => {
    finishGame(30);
    const fixture = TestBed.createComponent(FinalResults);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();

    expect(game.state()!.phase).toBe('setup');
    expect(game.state()!.deck).toEqual([]);
    expect(game.state()!.turns).toEqual([]);
    expect(game.scores()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.eyebrow')!.textContent).toContain(
      '0 points awarded',
    );
    expect(TestBed.inject(TimerService).running()).toBe(false);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledExactlyOnceWith(['/team-setup']);
  });
});
