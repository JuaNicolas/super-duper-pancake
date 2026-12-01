import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { GameService } from '../../core/services/game.service';
import { TeamSetup } from './team-setup';
import { prepareGame } from '../../testing/game-fixtures';
import { provideTranslations } from '../../core/i18n/translation.service';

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

  it('moves players but prevents continuing with unbalanced teams', () => {
    addPlayers(6);
    component.balance();
    component.movePlayer(component.teams()[0].players[0].id);
    expect(component.teams().map((team) => team.players.length)).toEqual([2, 4]);
    component.continue();
    expect(component.error()).toContain('Balance');
    expect(TestBed.inject(GameService).setupTeams).not.toHaveBeenCalled();
  });

  it('initializes a game when opening team setup directly', () => {
    addPlayers(4);
    component.balance();
    component.continue();
    expect(TestBed.inject(GameService).newGame).toHaveBeenCalledOnce();
    expect(TestBed.inject(GameService).setupTeams).toHaveBeenCalledWith(component.teams());
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/deck-selection']);
  });

  it('connects the roster form, balancing, switching, and removing players', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('input[name="playerName"]')!;
    const balance = element.querySelector<HTMLButtonElement>('button[mat-stroked-button]')!;
    const choose = element.querySelector<HTMLButtonElement>('div.actions button')!;
    expect(balance.disabled).toBe(true);
    expect(choose.disabled).toBe(true);

    for (let index = 1; index <= 4; index++) {
      input.value = `  Player ${index}  `;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
    }
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(component.players().map((player) => player.name)).toEqual([
      'Player 1',
      'Player 2',
      'Player 3',
      'Player 4',
    ]);
    expect(balance.disabled).toBe(false);
    balance.click();
    fixture.detectChanges();
    expect(choose.disabled).toBe(false);
    expect(element.querySelectorAll('.panel')).toHaveLength(2);

    element
      .querySelector<HTMLButtonElement>('[aria-label="Switch team: Move Player 1 to other team"]')!
      .click();
    choose.click();
    fixture.detectChanges();
    expect(component.teams().map((team) => team.players.length)).toEqual([1, 3]);
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('at least two');
    expect(game.setupTeams).not.toHaveBeenCalled();

    element.querySelector<HTMLButtonElement>('[aria-label="Remove Player 1"]')!.click();
    fixture.detectChanges();
    expect(component.players()).toHaveLength(3);
    expect(element.querySelectorAll('.panel')).toHaveLength(0);
    expect(balance.disabled).toBe(true);
    expect(choose.disabled).toBe(true);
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
    ).toContain('at least four');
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
    ).toContain('Use exactly two teams');
  });
});
