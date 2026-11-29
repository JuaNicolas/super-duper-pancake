import { TestBed } from '@angular/core/testing';
import {
  LANGUAGE_STORAGE_KEY,
  isTranslationKey,
  provideTranslations,
  translatedMessage,
  TranslationService,
} from './translation.service';
import en from './en.json';
import es from './es.json';

describe('TranslationService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  it.each([
    ['es', 'es'],
    ['es-MX', 'es'],
    ['ES-es', 'es'],
    ['en-GB', 'en'],
    ['fr-FR', 'en'],
    ['', 'en'],
  ])(
    'uses %s browser locale to initialize %s without storing an inferred preference',
    (locale, language) => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale);

      const translation = TestBed.inject(TranslationService);

      expect(translation.language()).toBe(language);
      expect(document.documentElement.lang).toBe(language);
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    },
  );

  it('uses the stored selection rather than the browser language', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-ES');
    localStorage.setItem(LANGUAGE_STORAGE_KEY, JSON.stringify('en'));

    expect(TestBed.inject(TranslationService).language()).toBe('en');
  });

  it.each(['"fr"', 'not JSON', '42'])(
    'recovers from invalid saved preference %s using the browser locale',
    (stored) => {
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-AR');
      localStorage.setItem(LANGUAGE_STORAGE_KEY, stored);

      expect(TestBed.inject(TranslationService).language()).toBe('es');
    },
  );

  it('switches immediately, interpolates values, and restores the selection after reload', () => {
    const translation = TestBed.inject(TranslationService);

    translation.setLanguage('es');

    expect(translation.language()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
    expect(translation.translate('errors.deckMinimum', { count: 50 })).toBe(
      'Elige un mazo con al menos 50 cartas únicas.',
    );
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(JSON.stringify('es'));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
    expect(TestBed.inject(TranslationService).language()).toBe('es');
  });

  it('rejects unsupported selections without altering language or persistence', () => {
    const translation = TestBed.inject(TranslationService);
    translation.setLanguage('es');

    expect(() => translation.setLanguage('fr')).toThrow('Idioma no compatible.');

    expect(translation.language()).toBe('es');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe(JSON.stringify('es'));
  });

  it('keeps live switching usable when local storage reads and writes are blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota', 'QuotaExceededError');
    });
    const translation = TestBed.inject(TranslationService);

    translation.setLanguage('es');

    expect(translation.language()).toBe('es');
    expect(translation.translate('common.settings')).toBe('Ajustes');
  });

  it('retranslates already-visible domain errors and success messages on switching', () => {
    const translation = TestBed.inject(TranslationService);
    const feedback = TestBed.runInInjectionContext(translatedMessage);
    feedback.fromError(translation.error('errors.deckMinimum', { count: 50 }), 'errors.startGame');
    expect(feedback.text()).toBe('Choose a deck with at least 50 unique cards.');

    translation.setLanguage('es');

    expect(feedback.text()).toBe('Elige un mazo con al menos 50 cartas únicas.');
    feedback.set('decks.saved');
    expect(feedback.text()).toBe('Mazo guardado.');
    translation.setLanguage('en');
    expect(feedback.text()).toBe('Deck saved.');
    feedback.clear();
    expect(feedback.text()).toBe('');
  });

  it('localizes unknown browser errors instead of exposing untranslated exception text', () => {
    const translation = TestBed.inject(TranslationService);
    translation.setLanguage('es');
    const feedback = TestBed.runInInjectionContext(translatedMessage);

    feedback.fromError(new Error('Browser-specific failure'), 'errors.fileRead');

    expect(feedback.text()).toBe('No se pudo leer el archivo.');
  });

  it('keeps catalog keys and interpolation parameters consistent in both languages', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en).filter(isTranslationKey)) {
      const parameters = (value: string) =>
        Array.from(value.matchAll(/\{\{\s*(\w+)\s*\}\}/g), (match) => match[1]).sort();
      expect(es[key].trim(), key).not.toBe('');
      expect(en[key].trim(), key).not.toBe('');
      expect(parameters(es[key]), key).toEqual(parameters(en[key]));
    }
  });
});
