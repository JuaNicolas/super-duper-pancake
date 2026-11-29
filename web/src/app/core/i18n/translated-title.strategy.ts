import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { isTranslationKey, TranslationService } from './translation.service';

@Injectable()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly translation = inject(TranslationService);
  private readonly title = inject(Title);
  private snapshot: RouterStateSnapshot | null = null;

  constructor() {
    super();
    effect(() => {
      this.translation.language();
      if (this.snapshot) this.renderTitle(this.snapshot);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.snapshot = snapshot;
    this.renderTitle(snapshot);
  }

  private renderTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot);
    if (!key) return;
    if (!isTranslationKey(key)) throw this.translation.error('errors.translationKey', { key });
    this.title.setTitle(this.translation.translate(key));
  }
}
