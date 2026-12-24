import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameService } from '../../core/services/game.service';
import { TeamSetup } from './team-setup';
import { prepareGame } from '../../testing/game-fixtures';
import { provideTranslations } from '../../core/i18n/translation.service';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

describe('TeamSetup', () => {
  let component: TeamSetup;
  let fixture: ComponentFixture<TeamSetup>;
  let game: GameService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [TeamSetup],
      providers: [provideRouter([]), ...provideTranslations()],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    game = TestBed.inject(GameService);
    vi.spyOn(game, 'newGame');
    vi.spyOn(game, 'setupTeams');
    fixture = TestBed.createComponent(TeamSetup);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  function addPlayers(count: number): void {
    for (let index = 0; index < count; index++) {
      component.playerName = `Player ${index + 1}`;
      component.addPlayer();
    }
  }

  it('tracks roster actions without sending names or invalid attempts', () => {
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    component.playerName = ' ';
    component.addPlayer();
    component.playerName = 'Private name';
    component.addPlayer();
    component.removePlayer(component.players()[0].id);
    expect(track.mock.calls).toEqual([['player_added'], ['player_removed']]);
  });

  it('balances even and odd player counts without losing players', () => {
    addPlayers(5);
    component.balance();
    expect(component.teams().map((team) => team.players.length)).toEqual([3, 2]);
    expect(
      new Set(component.teams().flatMap((team) => team.players.map((player) => player.id))).size,
    ).toBe(5);
    component.removePlayer(component.players()[4].id);
    component.balance();
    expect(component.teams().map((team) => team.players.length)).toEqual([2, 2]);
  });

  it('rejects blank names and clears stale teams when the roster changes', () => {
    component.playerName = '   ';
    component.addPlayer();
    expect(component.players()).toEqual([]);
    expect(component.error()).not.toBe('');
    addPlayers(4);
    component.balance();
    component.playerName = 'Another player';
    component.addPlayer();
    expect(component.teams()).toEqual([]);
  });

  it('moves players between teams and allows uneven rosters', () => {
    addPlayers(6);
    component.balance();
    component.movePlayer(component.teams()[0].players[0].id);
    expect(component.teams().map((team) => team.players.length)).toEqual([2, 4]);
    component.continue();
    expect(component.error()).toBe('');
    expect(TestBed.inject(GameService).setupTeams).toHaveBeenCalledWith(component.teams());
  });

  it('creates three or five teams when every team has at least two players', () => {
    addPlayers(10);
    component.changeTeamCount(5);
    component.balance();
    expect(component.teams().map((team) => team.players.length)).toEqual([2, 2, 2, 2, 2]);
    component.continue();
    expect(game.state()!.teams).toHaveLength(5);

    game.newGame();
    component.changeTeamCount(3);
    component.balance();
    expect(component.teams().map((team) => team.players.length)).toEqual([4, 3, 3]);
    component.continue();
    expect(game.state()!.teams).toHaveLength(3);
  });

  it('requires two players per selected team and refuses more than five teams', () => {
    addPlayers(5);
    component.changeTeamCount(3);
    component.balance();
    expect(component.teams()).toEqual([]);
    component.continue();
    expect(component.error()).toContain('at least 6 players');

    for (const count of [6, 7]) {
      component.changeTeamCount(count);
      expect(component.teamCount).toBe(3);
    }
  });

  it('rejects adding players 21 through 33', () => {
    addPlayers(20);

    for (let number = 21; number <= 33; number++) {
      component.playerName = `Player ${number}`;
      component.addPlayer();
    }
    fixture.detectChanges();

    expect(component.players()).toHaveLength(20);
    expect(component.error()).toContain('at most 20 players total');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      )!.disabled,
    ).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.lead + p')!.textContent,
    ).toContain('20 of 20 maximum');
  });

  it('initializes a game when opening team setup directly', () => {
    addPlayers(4);
    component.balance();
    component.continue();
    expect(TestBed.inject(GameService).newGame).toHaveBeenCalledOnce();
    expect(TestBed.inject(GameService).setupTeams).toHaveBeenCalledWith(component.teams());
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/deck-selection']);
  });

  it('rejects overlong names without discarding an already balanced roster', () => {
    addPlayers(4);
    component.balance();
    const before = structuredClone(component.teams());
    component.playerName = 'P'.repeat(61);

    component.addPlayer();
    fixture.detectChanges();

    expect(component.players()).toHaveLength(4);
    expect(component.teams()).toEqual(before);
    expect(component.playerName).toHaveLength(61);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!.textContent,
    ).toContain('between 1 and 60');
  });

  it('blocks continuing before teams exist', () => {
    component.continue();
    fixture.detectChanges();

    expect(game.state()).toBeNull();
    expect(game.newGame).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!.textContent,
    ).toContain('at least 4 players');
  });

  it('persists edited team-name inputs with defaults for blank names', async () => {
    addPlayers(4);
    const inputs = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
      '.grid.two input',
    );
    inputs[0].value = '  Winners  ';
    inputs[1].value = '';
    for (const input of inputs) input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    component.balance();
    fixture.detectChanges();
    expect(
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('h2'), (heading) =>
        heading.textContent?.trim(),
      ),
    ).toEqual(['Winners', 'Team 2']);

    component.continue();

    expect(game.state()!.teams.map((team) => team.name)).toEqual(['Winners', 'Team 2']);
    expect(game.state()!.phase).toBe('deck-selection');
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledExactlyOnceWith(['/deck-selection']);
  });

  it.each([false, true])(
    'protects saved progress until replacement is confirmed (confirmed: %s)',
    (confirmed) => {
      prepareGame(game);
      const before = structuredClone(game.state());
      vi.mocked(game.newGame).mockClear();
      vi.mocked(game.setupTeams).mockClear();
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(confirmed);
      addPlayers(4);
      component.balance();

      component.continue();

      expect(confirm).toHaveBeenCalledOnce();
      if (confirmed) {
        expect(game.newGame).toHaveBeenCalledOnce();
        expect(game.state()!.phase).toBe('deck-selection');
        expect(game.state()!.deck).toEqual([]);
        expect(game.state()!.teams).toEqual(component.teams());
        expect(TestBed.inject(Router).navigate).toHaveBeenCalledOnce();
      } else {
        expect(game.state()).toEqual(before);
        expect(game.newGame).not.toHaveBeenCalled();
        expect(game.setupTeams).not.toHaveBeenCalled();
        expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
      }
    },
  );

  it.each(['setup', 'deck-selection'] as const)(
    'reuses existing %s state rather than unnecessarily resetting the game',
    (phase) => {
      game.newGame();
      if (phase === 'deck-selection') {
        addPlayers(4);
        component.balance();
        game.setupTeams(component.teams());
      } else {
        addPlayers(4);
        component.balance();
      }
      vi.mocked(game.newGame).mockClear();
      vi.mocked(game.setupTeams).mockClear();
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

      component.continue();

      expect(game.newGame).not.toHaveBeenCalled();
      expect(game.setupTeams).toHaveBeenCalledExactlyOnceWith(component.teams());
      expect(confirm).toHaveBeenCalledTimes(phase === 'setup' ? 0 : 1);
      expect(game.state()!.phase).toBe('deck-selection');
    },
  );

  it('renders service validation errors without navigating to deck selection', () => {
    addPlayers(4);
    component.balance();
    component.teamNames[0] = 'T'.repeat(81);

    component.continue();
    fixture.detectChanges();

    expect(game.state()!.phase).toBe('setup');
    expect(game.state()!.teams).toEqual([]);
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')!.textContent,
    ).toContain('Use 2–5 teams');
  });
});
