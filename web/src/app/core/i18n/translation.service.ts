import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, isDevMode, signal } from '@angular/core';
import { TranslocoService, provideTransloco } from '@jsverse/transloco';
import { StorageService } from '../services/storage.service';
import en from './en.json';
import es from './es.json';

export type TranslationKey = keyof typeof en;
export type TranslationParams = Readonly<Record<string, string | number>>;
const languages = [
  { code: 'en', label: 'settings.english' },
  { code: 'es', label: 'settings.spanish' },
] as const satisfies readonly { code: string; label: TranslationKey }[];
export type Language = (typeof languages)[number]['code'];
export const LANGUAGE_STORAGE_KEY = 'party-cards.language.v1';
const catalogs: Record<Language, Record<TranslationKey, string>> = { en, es };

function isLanguage(value: unknown): value is Language {
  return languages.some((language) => language.code === value);
}

export function isTranslationKey(key: string): key is TranslationKey {
  return Object.hasOwn(en, key);
}

export function provideTranslations() {
  return provideTransloco({
    config: {
      availableLangs: languages.map((language) => language.code),
      defaultLang: 'en',
      fallbackLang: 'en',
      reRenderOnLangChange: true,
      prodMode: !isDevMode(),
    },
  });
}

export class TranslationError extends Error {
  constructor(
    message: string,
    readonly key: TranslationKey,
    readonly params: TranslationParams,
  ) {
    super(message);
  }
}

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly engine = inject(TranslocoService);
  private readonly storage = inject(StorageService);
  private readonly document = inject(DOCUMENT);
  private readonly languageValue = signal<Language>('en');
  readonly language = this.languageValue.asReadonly();
  readonly languages = languages;

  constructor() {
    for (const { code } of languages) {
      this.engine.setTranslation(catalogs[code], code);
    }
    const stored = this.storage.read<unknown>(LANGUAGE_STORAGE_KEY);
    const browser = globalThis.navigator?.language?.toLowerCase().split('-')[0];
    const language = isLanguage(stored) ? stored : isLanguage(browser) ? browser : 'en';
    if (stored !== null && !isLanguage(stored)) {
      this.storage.remove(LANGUAGE_STORAGE_KEY);
    }
    this.applyLanguage(language);
  }

  setLanguage(language: string): void {
    if (!isLanguage(language)) throw this.error('errors.language');
    this.applyLanguage(language);
    this.storage.write(LANGUAGE_STORAGE_KEY, language);
  }

  translate(key: TranslationKey, params: TranslationParams = {}): string {
    return this.engine.translate<string>(key, params, this.language());
  }

  error(key: TranslationKey, params: TranslationParams = {}): TranslationError {
    return new TranslationError(this.translate(key, params), key, params);
  }

  private applyLanguage(language: Language): void {
    this.engine.setActiveLang(language);
    this.languageValue.set(language);
    this.document.documentElement.lang = language;
  }
}

export function translatedMessage() {
  const translation = inject(TranslationService);
  const value = signal<{ key: TranslationKey; params: TranslationParams } | null>(null);
  return {
    text: computed(() => {
      const message = value();
      return message ? translation.translate(message.key, message.params) : '';
    }),
    set: (key: TranslationKey, params: TranslationParams = {}) => value.set({ key, params }),
    clear: () => value.set(null),
    fromError: (error: unknown, fallback: TranslationKey) =>
      value.set(error instanceof TranslationError ? error : { key: fallback, params: {} }),
  };
}
