import { Component, inject } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../translate.pipe';

@Component({
  selector: 'app-language-selector',
  imports: [MatFormFieldModule, MatSelectModule, TranslatePipe],
  template: `
    <mat-form-field>
      <mat-label>{{ 'settings.language' | translate }}</mat-label>
      <mat-select
        [value]="translation.language()"
        [aria-label]="'settings.language' | translate"
        (selectionChange)="translation.setLanguage($event.value)"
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
}
