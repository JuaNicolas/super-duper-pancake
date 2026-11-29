import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from '../../app';
import { Home } from '../../pages/home/home';
import { TeamSetup } from '../../pages/team-setup/team-setup';
import { DeckSelection } from '../../pages/deck-selection/deck-selection';
import { DeckManagement } from '../../pages/deck-management/deck-management';
import { Gameplay } from '../../pages/gameplay/gameplay';
import { RoundSummary } from '../../pages/round-summary/round-summary';
import { FinalResults } from '../../pages/final-results/final-results';
import { Rules } from '../../pages/rules/rules';
import { Settings } from '../../pages/settings/settings';
import { GameService } from '../services/game.service';
import { TimerService } from '../services/timer.service';
import { TurnSoundService } from '../services/turn-sound.service';
import { completeRound, prepareGame, TEST_NOW } from '../../testing/game-fixtures';
import { provideTranslations, TranslationKey, TranslationService } from './translation.service';

describe('Live translated UI', () => {
  let game: GameService;
  let translation: TranslationService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(TEST_NOW);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), ...provideTranslations()],
    });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(TurnSoundService), 'enable').mockImplementation(() => {});
    vi.spyOn(TestBed.inject(TurnSoundService), 'play').mockImplementation(() => {});
    game = TestBed.inject(GameService);
    translation = TestBed.inject(TranslationService);
    prepareGame(game);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  const pages: { component: Type<unknown>; key: TranslationKey }[] = [
    { component: App, key: 'app.footer' },
    { component: Home, key: 'home.title' },
    { component: TeamSetup, key: 'teams.title' },
    { component: DeckSelection, key: 'selection.title' },
    { component: DeckManagement, key: 'decks.title' },
    { component: Gameplay, key: 'game.handoff' },
    { component: RoundSummary, key: 'summary.title' },
    { component: FinalResults, key: 'results.tie' },
    { component: Rules, key: 'rules.title' },
    { component: Settings, key: 'settings.title' },
  ];

  it.each(pages)(
    'retranslates $key without recreating its component or changing the game',
    ({ component, key }) => {
      if (component === RoundSummary) completeRound(game);
      const fixture = TestBed.createComponent(component);
      fixture.detectChanges();
      const instance = fixture.componentInstance;
      const before = structuredClone(game.state());
      const element = fixture.nativeElement as HTMLElement;
      const params = { round: 1 };
      expect(element.textContent).toContain(translation.translate(key, params));

      translation.setLanguage('es');
      fixture.detectChanges();

      expect(element.textContent).toContain(translation.translate(key, params));
      expect(element.textContent).not.toMatch(/\b(?:home|game|summary|errors)\.[a-zA-Z]+/);
      expect(fixture.componentInstance).toBe(instance);
      expect(game.state()).toEqual(before);
      translation.setLanguage('en');
      fixture.detectChanges();
      expect(element.textContent).toContain(translation.translate(key, params));
    },
  );

  it('updates an existing validation alert without discarding the editor contents', () => {
    const fixture = TestBed.createComponent(DeckManagement);
    const component = fixture.componentInstance;
    component.deckName = 'My cast';
    component.characters = 'Ada\nada';
    component.save();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('Invalid deck');

    translation.setLanguage('es');
    fixture.detectChanges();

    expect(element.querySelector('[role="alert"]')!.textContent).toContain('Mazo no válido');
    expect(component.deckName).toBe('My cast');
    expect(component.characters).toBe('Ada\nada');
  });

  it('retranslates the winner and final totals while keeping team names and card identities', () => {
    for (let round = 1; round <= 3; round++) {
      completeRound(game);
      if (round < 3) game.nextRound();
    }
    const fixture = TestBed.createComponent(FinalResults);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const before = structuredClone(game.state());
    expect(element.querySelector('h1')!.textContent).toBe('Team A wins!');

    translation.setLanguage('es');
    fixture.detectChanges();

    expect(element.querySelector('h1')!.textContent).toBe('¡Gana Team A!');
    expect(element.querySelector('.eyebrow')!.textContent).toContain('150 puntos obtenidos');
    expect(element.querySelector('caption')!.textContent).toContain('Marcador de equipos');
    expect(game.state()).toEqual(before);
  });

  it('localizes a countdown already underway without restarting it or starting the turn early', () => {
    const fixture = TestBed.createComponent(Gameplay);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.start-turn')!.click();
    fixture.detectChanges();
    vi.advanceTimersByTime(1000);

    translation.setLanguage('es');
    fixture.detectChanges();

    expect(element.querySelector('.countdown-label')!.textContent).toBe('Prepárate');
    expect(element.querySelector('.countdown-number')!.textContent).toBe('2');
    expect(element.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe(
      'Cuenta atrás del turno',
    );
    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(element.querySelector('.countdown-number')!.textContent).toBe('¡YA!');
    expect(TestBed.inject(TimerService).running()).toBe(false);
    expect(game.currentCard()).toBeNull();
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(TestBed.inject(TimerService).remaining()).toBe(60);
    expect(element.querySelector('.turn-actions')!.textContent).toContain('Acierto +1');
    expect(element.querySelector('[role="timer"]')!.getAttribute('aria-label')).toBe(
      'Segundos restantes',
    );
  });
});
