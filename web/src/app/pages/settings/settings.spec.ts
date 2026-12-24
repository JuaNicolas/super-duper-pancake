import { TestBed } from '@angular/core/testing';
import { TitleStrategy, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { routes } from '../../app.routes';
import { LANGUAGE_STORAGE_KEY, provideTranslations } from '../../core/i18n/translation.service';
import { TranslatedTitleStrategy } from '../../core/i18n/translated-title.strategy';
import { GameService } from '../../core/services/game.service';
import { TimerService } from '../../core/services/timer.service';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';
import { prepareGame } from '../../testing/game-fixtures';
import { Rules } from '../rules/rules';

describe('Application language settings', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        ...provideTranslations(),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
    document.documentElement.lang = 'en';
  });

  it('switches language from the accessible selector without navigation or game reset', async () => {
    const game = TestBed.inject(GameService);
    prepareGame(game);
    game.startTurn();
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    const before = structuredClone(game.state());
    const harness = await RouterTestingHarness.create('/settings');
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const select = await loader.getHarness(MatSelectHarness);
    expect(document.title).toBe('Settings · Party Cards');

    await select.open();
    await select.clickOptions({ text: 'Español' });
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toBe(
      'Ajustes de la aplicación',
    );
    expect(await select.getValueText()).toBe('Español');
    expect(document.documentElement.lang).toBe('es');
    expect(document.title).toBe('Ajustes · Party Cards');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(JSON.stringify('es'));
    expect(track).toHaveBeenCalledWith('language_changed');
    expect(TestBed.inject(Router).url).toBe('/settings');
    expect(game.state()).toEqual(before);
    expect(TestBed.inject(TimerService).running()).toBe(true);

    await harness.navigateByUrl('/rules', Rules);
    expect(document.title).toBe('Reglas · Party Cards');
    expect(harness.routeNativeElement!.textContent).toContain('una respuesta por carta');
  });
});
