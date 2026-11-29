import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { TranslationService } from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, MatFormFieldModule, MatSelectModule, MatButtonModule, TranslatePipe],
  templateUrl: './settings.html',
})
export class Settings {
  readonly translation = inject(TranslationService);
}
