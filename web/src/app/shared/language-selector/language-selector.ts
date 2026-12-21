import { Component, inject } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../translate.pipe';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

@Component({
  selector: 'app-language-selector',
  imports: [MatFormFieldModule, MatSelectModule, TranslatePipe],
  template: `
    <mat-form-field>
      <mat-label>{{ 'settings.language' | translate }}</mat-label>
      <mat-select
        [value]="translation.language()"
        [aria-label]="'settings.language' | translate"
        (selectionChange)="setLanguage($event.value)"
      >
        @for (language of translation.languages; track language.code) {
          <mat-option [value]="language.code">{{ language.label | translate }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
})
export class LanguageSelector {
  readonly translation = inject(TranslationService);
  private readonly analytics = inject(AnalyticsConsentService);

  setLanguage(language: string): void {
    if (language === this.translation.language()) return;
    this.translation.setLanguage(language);
    this.analytics.track('language_changed');
  }
}
