import { Pipe, PipeTransform, inject } from '@angular/core';
import {
  TranslationKey,
  TranslationParams,
  TranslationService,
} from '../core/i18n/translation.service';

@Pipe({ name: 'translate', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly translation = inject(TranslationService);

  transform(key: TranslationKey, params?: TranslationParams): string {
    return this.translation.translate(key, params);
  }
}
