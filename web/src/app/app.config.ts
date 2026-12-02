import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, TitleStrategy } from '@angular/router';
import { routes } from './app.routes';
import { provideTranslations } from './core/i18n/translation.service';
import { TranslatedTitleStrategy } from './core/i18n/translated-title.strategy';
import { COORDINATE_GAME_TABS } from './core/services/game.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    ...provideTranslations(),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    { provide: COORDINATE_GAME_TABS, useValue: true },
  ],
};
