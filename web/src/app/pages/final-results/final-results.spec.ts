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
  ])('derives $winner and all three rounds of scores from turn history', ({ points, winner }) => {
    finishGame(points);

    const component = TestBed.createComponent(FinalResults).componentInstance;

    expect(game.state()!.phase).toBe('finished');
    expect(component.winner()).toBe(winner);
    expect(component.totalPoints()).toBe(150);
    expect(game.scores().map(({ rounds, total }) => [...rounds, total])).toEqual([
      [points, points, points, points * 3],
      [50 - points, 50 - points, 50 - points, (50 - points) * 3],
    ]);
  });

  it('renders safely without saved results and derives the total rather than assuming 150', () => {
    const component = TestBed.createComponent(FinalResults).componentInstance;

    expect(component.winner()).toBe("It's a tie!");
    expect(component.totalPoints()).toBe(0);
    expect(game.scores()).toEqual([]);
  });

  it('starts a clean setup and navigates when playing again', () => {
    finishGame(30);
    const component = TestBed.createComponent(FinalResults).componentInstance;

    component.again();

    expect(game.state()!.phase).toBe('setup');
    expect(game.state()!.deck).toEqual([]);
    expect(game.state()!.turns).toEqual([]);
    expect(game.scores()).toEqual([]);
    expect(component.totalPoints()).toBe(0);
    expect(TestBed.inject(TimerService).running()).toBe(false);
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledExactlyOnceWith(['/team-setup']);
  });
});
