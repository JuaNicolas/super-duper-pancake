import { TestBed } from '@angular/core/testing';
import {
  ANALYTICS_CONSENT_KEY,
  AnalyticsConsentService,
  CLARITY_PROJECT_ID,
  RELOAD_FOR_ANALYTICS,
} from './analytics-consent.service';
import { ClarityService } from './clarity.service';
import { StorageService } from './storage.service';

describe('AnalyticsConsentService', () => {
  const clarity = {
    init: vi.fn(() => true),
    consentV2: vi.fn(),
    consent: vi.fn(),
    event: vi.fn(),
  };
  const reload = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: CLARITY_PROJECT_ID, useValue: 'project123' },
        { provide: ClarityService, useValue: clarity },
        { provide: RELOAD_FOR_ANALYTICS, useValue: reload },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts and sends an event only after consent, then remembers the choice', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    expect(service.choice()).toBe('pending');
    expect(clarity.init).not.toHaveBeenCalled();

    service.choose('accepted');
    expect(localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe('"accepted"');
    expect(clarity.init).toHaveBeenCalledWith('project123');
    expect(clarity.consentV2).toHaveBeenCalledWith({
      ad_Storage: 'denied',
      analytics_Storage: 'granted',
    });
    expect(clarity.event).toHaveBeenCalledExactlyOnceWith('app_start');
    service.choose('accepted');
    expect(clarity.event).toHaveBeenCalledOnce();
  });

  it('restores an accepted choice on startup but never starts for a declined choice', () => {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, '"accepted"');
    expect(TestBed.inject(AnalyticsConsentService).choice()).toBe('accepted');
    expect(clarity.event).toHaveBeenCalledExactlyOnceWith('app_start');

    TestBed.resetTestingModule();
    vi.clearAllMocks();
    localStorage.setItem(ANALYTICS_CONSENT_KEY, '"declined"');
    TestBed.configureTestingModule({
      providers: [
        { provide: CLARITY_PROJECT_ID, useValue: 'project123' },
        { provide: ClarityService, useValue: clarity },
      ],
    });
    expect(TestBed.inject(AnalyticsConsentService).choice()).toBe('declined');
    expect(clarity.init).not.toHaveBeenCalled();
  });

  it('withdraws consent and reloads after persisting the choice', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    service.choose('accepted');
    service.choose('declined');
    expect(localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe('"declined"');
    expect(clarity.consentV2).toHaveBeenLastCalledWith({
      ad_Storage: 'denied',
      analytics_Storage: 'denied',
    });
    expect(clarity.consent).toHaveBeenCalledWith(false);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('withdraws consent in another active tab when the stored choice changes', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    service.choose('accepted');
    localStorage.setItem(ANALYTICS_CONSENT_KEY, '"declined"');
    window.dispatchEvent(new StorageEvent('storage', { key: ANALYTICS_CONSENT_KEY }));
    expect(clarity.consent).toHaveBeenCalledWith(false);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not start if consent cannot be saved', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    vi.spyOn(TestBed.inject(StorageService), 'write').mockReturnValue(false);
    service.choose('accepted');
    expect(service.error()).toBe(true);
    expect(service.choice()).toBe('pending');
    expect(clarity.init).not.toHaveBeenCalled();
  });

  it('reports a failed withdrawal and sends denial even when storage fails', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    service.choose('accepted');
    vi.spyOn(TestBed.inject(StorageService), 'write').mockReturnValue(false);
    service.choose('declined');
    expect(service.error()).toBe(true);
    expect(clarity.consent).toHaveBeenCalledWith(false);
    expect(reload).not.toHaveBeenCalled();
    service.track('card_correct');
    window.dispatchEvent(new StorageEvent('storage', { key: ANALYTICS_CONSENT_KEY }));
    service.track('game_started');
    expect(clarity.event).not.toHaveBeenCalledWith('card_correct');
    expect(clarity.event).not.toHaveBeenCalledWith('game_started');
    expect(clarity.init).toHaveBeenCalledOnce();
  });

  it('only forwards custom events while consent is active', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    service.track('game_started');
    service.choose('declined');
    service.track('game_started');
    expect(clarity.event).not.toHaveBeenCalled();

    service.choose('accepted');
    service.track('game_started');
    expect(clarity.event).toHaveBeenLastCalledWith('game_started');
    service.choose('declined');
    service.track('card_correct');
    expect(clarity.event).not.toHaveBeenCalledWith('card_correct');
  });

  it('reports event failures without interrupting the user action', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    service.choose('accepted');
    clarity.event.mockImplementationOnce(() => {
      throw new Error('SDK failure');
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => service.track('game_started')).not.toThrow();
    expect(service.error()).toBe(true);
    expect(log).toHaveBeenCalled();
  });

  it('does not send events if the SDK consent call fails, and still allows withdrawal', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    clarity.consentV2.mockImplementationOnce(() => {
      throw new Error('SDK failure');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    service.choose('accepted');
    service.track('game_started');
    expect(service.error()).toBe(true);
    expect(clarity.event).not.toHaveBeenCalled();
    service.choose('declined');
    expect(clarity.consent).toHaveBeenCalledWith(false);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('reports SDK startup failures without breaking the app', () => {
    const service = TestBed.inject(AnalyticsConsentService);
    clarity.init.mockImplementationOnce(() => {
      throw new Error('SDK failure');
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => service.choose('accepted')).not.toThrow();
    expect(service.error()).toBe(true);
    expect(clarity.event).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });
});
