import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { DeckService } from '../../core/services/deck.service';
import { GameService } from '../../core/services/game.service';
import { Deck } from '../../core/models/game.models';
import { GAME_CARD_COUNT } from '../../core/game-rules';
import {
  translatedMessage,
  TranslationKey,
  TranslationService,
} from '../../core/i18n/translation.service';
import { TranslatePipe } from '../../shared/translate.pipe';

@Component({
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    TranslatePipe,
  ],
  selector: 'app-deck-management',
  styleUrl: './deck-management.scss',
  templateUrl: './deck-management.html',
})
export class DeckManagement {
  private readonly translation = inject(TranslationService);
  private readonly feedback = translatedMessage();
  private readonly failure = translatedMessage();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  readonly decks = inject(DeckService);
  readonly game = inject(GameService);
  readonly message = this.feedback.text;
  readonly error = this.failure.text;
  readonly cardCount = GAME_CARD_COUNT;
  editingId: string | null = null;
  deckName = '';
  characters = '';
  json = '';

  actionLabel(deck: Deck, action: TranslationKey): string {
    return this.translation.translate('decks.actionLabel', {
      action: this.translation.translate(action),
      name: deck.builtIn ? this.translation.translate('decks.starterName') : deck.name,
    });
  }

  edit(deck: Deck): void {
    this.editingId = deck.builtIn ? null : deck.id;
    this.deckName = deck.builtIn
      ? this.translation.translate('decks.copyName', {
          name: this.translation.translate('decks.starterName'),
        })
      : deck.name;
    this.characters = deck.cards.map((card) => card.name).join('\n');
    this.feedback.set('decks.loaded');
  }

  clear(): void {
    this.editingId = null;
    this.deckName = '';
    this.characters = '';
  }

  save(): void {
    this.perform(() => {
      this.decks.save({
        id: this.editingId ?? crypto.randomUUID(),
        name: this.deckName.trim(),
        cards: this.characters
          .split('\n')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ id: crypto.randomUUID(), name })),
      });
      this.clear();
    }, 'decks.saved');
  }

  delete(deck: Deck): void {
    if (window.confirm(this.translation.translate('decks.deleteConfirm', { name: deck.name }))) {
      if (this.perform(() => this.decks.delete(deck.id), 'decks.deleted')) {
        this.heading()?.nativeElement.focus();
      }
    }
  }

  import(): void {
    this.perform(() => this.decks.importJson(this.json), 'decks.imported');
  }

  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      this.failure.set('errors.fileSize');
      input.value = '';
      return;
    }
    try {
      this.json = await file.text();
      this.import();
    } catch {
      this.failure.set('errors.fileRead');
    }
    input.value = '';
  }

  export(deck: Deck): void {
    this.perform(() => {
      this.json = this.decks.exportJson(deck.id);
      const url = URL.createObjectURL(new Blob([this.json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'party-cards-deck.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }, 'decks.exported');
  }

  private perform(action: () => void, success: TranslationKey): boolean {
    this.failure.clear();
    this.feedback.clear();
    try {
      action();
      this.feedback.set(success);
      return true;
    } catch (error) {
      this.failure.fromError(error, 'errors.deckOperation');
      return false;
    }
  }
}
