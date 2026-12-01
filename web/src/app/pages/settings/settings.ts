import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '../../shared/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

@Component({
  selector: 'app-settings',
  imports: [RouterLink, LanguageSelector, MatButtonModule, TranslatePipe],
  templateUrl: './settings.html',
})
export class Settings {}
