import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { provideRouter, Router } from '@angular/router';
import { Component, signal } from '@angular/core';
import { GameService } from './core/services/game.service';
import { provideTranslations } from './core/i18n/translation.service';
import {
  ANALYTICS_CONSENT_KEY,
  AnalyticsConsentService,
  CLARITY_PROJECT_ID,
} from './core/services/analytics-consent.service';
import { ClarityService } from './core/services/clarity.service';

@Component({ template: '' })
class TestPage {}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), ...provideTranslations()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render navigation and a skip link', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand')?.textContent).toContain('Party Cards');
    expect(compiled.querySelector('.skip-link')?.getAttribute('href')).toBe('#main');
    expect(compiled.querySelector('nav')?.getAttribute('aria-label')).toBe('Main navigation');
  });

  it('shows a dismissible time-up alert in the app shell', () => {
    const timeUp = signal(false);
    TestBed.overrideProvider(GameService, {
      useValue: {
        access: signal('ready'),
        invalidSave: signal(false),
        clockRestarted: signal(false),
        timeUp,
        dismissTimeUp: () => timeUp.set(false),
      },
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[role="alert"]')).toBeNull();
    timeUp.set(true);
    fixture.detectChanges();
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain("Time's up!");
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('Sound unavailable');
    compiled.querySelector<HTMLButtonElement>('.time-up button')!.click();
    fixture.detectChanges();
    expect(compiled.querySelector('[role="alert"]')).toBeNull();
  });

  it('offers consent without loading Clarity when declined', () => {
    localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    const init = vi.fn();
    TestBed.overrideProvider(CLARITY_PROJECT_ID, { useValue: 'project123' });
    TestBed.overrideProvider(ClarityService, { useValue: { init } });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const notice = fixture.nativeElement.querySelector('.analytics-notice') as HTMLElement;
    expect(notice.textContent).toContain('session recordings');
    expect(init).not.toHaveBeenCalled();
    notice.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.analytics-notice')).toBeNull();
    expect(localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe('"declined"');
    expect(init).not.toHaveBeenCalled();
    localStorage.removeItem(ANALYTICS_CONSENT_KEY);
  });

  it('tracks only fixed route names after consent, including the current page', async () => {
    localStorage.removeItem(ANALYTICS_CONSENT_KEY);
    TestBed.overrideProvider(CLARITY_PROJECT_ID, { useValue: 'project123' });
    TestBed.overrideProvider(ClarityService, {
      useValue: { init: () => true, consentV2: vi.fn(), event: vi.fn() },
    });
    const router = TestBed.inject(Router);
    router.resetConfig([
      { path: '', component: TestPage },
      { path: 'settings', component: TestPage },
    ]);
    const fixture = TestBed.createComponent(App);
    const analytics = TestBed.inject(AnalyticsConsentService);
    const track = vi.spyOn(analytics, 'track');
    await router.navigateByUrl('/settings?private=value');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(track).not.toHaveBeenCalled();

    analytics.choose('accepted');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(track.mock.calls).toEqual([['app_start'], ['view_settings']]);

    await router.navigateByUrl('/?other=private');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(track.mock.calls).toEqual([['app_start'], ['view_settings'], ['view_home']]);
    localStorage.removeItem(ANALYTICS_CONSENT_KEY);
  });
});
