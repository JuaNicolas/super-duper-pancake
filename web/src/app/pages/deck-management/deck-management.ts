import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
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
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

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
  private readonly analytics = inject(AnalyticsConsentService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly importButton = viewChild('importButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  private importRevision = 0;
  readonly decks = inject(DeckService);
  readonly game = inject(GameService);
  readonly message = this.feedback.text;
  readonly error = this.failure.text;
  readonly cardCount = GAME_CARD_COUNT;
  editingId: string | null = null;
  deckName = '';
  characters = '';
  json = '';
  readonly pendingImport = signal<{ json: string; existing: Deck; incomingName: string } | null>(
    null,
  );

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
    this.analytics.track(deck.builtIn ? 'deck_copy_started' : 'deck_edit_started');
  }

  clear(): void {
    this.editingId = null;
    this.deckName = '';
    this.characters = '';
  }

  save(): void {
    const editing = this.editingId !== null;
    const saved = this.perform(() => {
      this.decks.save({
        id: this.editingId ?? crypto.randomUUID(),
        name: this.deckName.trim(),
        ...(this.decks.decks().find((deck) => deck.id === this.editingId)?.origin
          ? { origin: 'import' as const }
          : {}),
        cards: this.characters
          .split('\n')
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({ id: crypto.randomUUID(), name })),
      });
      this.clear();
    }, 'decks.saved');
    if (saved) this.analytics.track(editing ? 'deck_updated' : 'deck_created');
  }

  delete(deck: Deck): void {
    if (window.confirm(this.translation.translate('decks.deleteConfirm', { name: deck.name }))) {
      if (this.perform(() => this.decks.delete(deck.id), 'decks.deleted')) {
        this.analytics.track('deck_deleted');
        this.heading()?.nativeElement.focus();
      }
    }
  }

  import(): void {
    this.importRevision++;
    this.pendingImport.set(null);
    this.failure.clear();
    this.feedback.clear();
    try {
      const result = this.decks.importJson(this.json);
      if (result.status === 'collision') {
        this.pendingImport.set({
          json: this.json,
          existing: result.existing,
          incomingName: result.incomingName,
        });
      } else {
        this.feedback.set('decks.imported');
        this.analytics.track('deck_imported');
      }
    } catch (error) {
      this.failure.fromError(error, 'errors.deckOperation');
    }
  }

  resolveImport(mode: 'copy' | 'replace'): void {
    const pending = this.pendingImport();
    if (!pending) return;
    if (
      mode === 'replace' &&
      !window.confirm(
        this.translation.translate('decks.replaceConfirm', { name: pending.existing.name }),
      )
    )
      return;
    if (
      this.perform(
        () =>
          this.decks.importJson(
            pending.json,
            mode === 'copy' ? { mode } : { mode, existing: pending.existing },
          ),
        'decks.imported',
      )
    ) {
      this.analytics.track('deck_imported');
      this.pendingImport.set(null);
      this.importButton()?.nativeElement.focus();
    }
  }

  cancelImport(): void {
    if (this.pendingImport()) this.analytics.track('deck_import_cancelled');
    this.importRevision++;
    this.pendingImport.set(null);
    this.importButton()?.nativeElement.focus();
  }

  jsonChanged(): void {
    this.importRevision++;
    this.pendingImport.set(null);
  }

  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const revision = ++this.importRevision;
    input.value = '';
    this.pendingImport.set(null);
    this.failure.clear();
    this.feedback.clear();
    if (file.size > 1_000_000) {
      this.failure.set('errors.fileSize');
      return;
    }
    try {
      const json = await file.text();
      if (revision !== this.importRevision) return;
      this.json = json;
      this.import();
    } catch {
      if (revision === this.importRevision) this.failure.set('errors.fileRead');
    }
  }

  export(deck: Deck): void {
    this.jsonChanged();
    const exported = this.perform(() => {
      this.json = this.decks.exportJson(deck.id);
      const url = URL.createObjectURL(new Blob([this.json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'party-cards-deck.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }, 'decks.exported');
    if (exported) this.analytics.track('deck_exported');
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
