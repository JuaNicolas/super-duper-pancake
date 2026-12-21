import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '../../shared/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, LanguageSelector, MatButtonModule, TranslatePipe],
  templateUrl: './settings.html',
})
export class Settings {
  readonly analytics = inject(AnalyticsConsentService);
}
