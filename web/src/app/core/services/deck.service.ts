import { Injectable, inject, signal } from '@angular/core';
import { Deck } from '../models/game.models';
import { MAX_STORAGE_CHARACTERS, StorageService } from './storage.service';
import { validDeck } from './validation';
import { TranslationService } from '../i18n/translation.service';

export const DECK_STORAGE_KEY = 'party-cards.decks.v1';

type ImportResolution = { mode: 'copy' } | { mode: 'replace'; existing: Deck };
type ImportResult =
  { status: 'imported' } | { status: 'collision'; existing: Deck; incomingName: string };

const BUILT_IN: Deck = {
  id: 'classic-characters',
  name: 'Party classics',
  builtIn: true,
  cards: [
    'Harry Potter',
    'Hermione Granger',
    'Darth Vader',
    'Yoda',
    'Princess Leia',
    'Luke Skywalker',
    'Spider-Man',
    'Batman',
    'Wonder Woman',
    'Superman',
    'Iron Man',
    'The Hulk',
    'Sherlock Holmes',
    'James Bond',
    'Indiana Jones',
    'Jack Sparrow',
    'Mary Poppins',
    'Mr Bean',
    'Shrek',
    'Donkey',
    'Elsa',
    'Olaf',
    'Simba',
    'Mufasa',
    'Mickey Mouse',
    'Minnie Mouse',
    'Donald Duck',
    'Bugs Bunny',
    'Scooby-Doo',
    'SpongeBob SquarePants',
    'Homer Simpson',
    'Marge Simpson',
    'Barbie',
    'Ken',
    'Mario',
    'Luigi',
    'Pikachu',
    'Sonic the Hedgehog',
    'Winnie the Pooh',
    'Paddington Bear',
    'Peter Pan',
    'Captain Hook',
    'Cinderella',
    'Snow White',
    'Little Red Riding Hood',
    'Robin Hood',
    'Dracula',
    'Frankenstein’s Monster',
    'Santa Claus',
    'The Tooth Fairy',
    'Albert Einstein',
    'Marie Curie',
    'Cleopatra',
    'Leonardo da Vinci',
    'William Shakespeare',
    'Frida Kahlo',
    'Vincent van Gogh',
    'Neil Armstrong',
    'Serena Williams',
    'Lionel Messi',
    'Beyoncé',
    'Taylor Swift',
    'Elvis Presley',
    'Freddie Mercury',
    'Charlie Chaplin',
    'The Little Mermaid',
    'Willy Wonka',
    'The Grinch',
    'Wednesday Addams',
    'Gandalf',
  ].map((name, index) => ({ id: `classic-${index + 1}`, name })),
};

@Injectable({ providedIn: 'root' })
export class DeckService {
  private readonly translation = inject(TranslationService);
  private readonly storage = inject(StorageService);
  private readonly decksValue = signal<Deck[]>([structuredClone(BUILT_IN)]);
  readonly decks = this.decksValue.asReadonly();
  private readonly invalidSavedDecks: boolean;

  constructor() {
    const saved = this.storage.read<unknown>(DECK_STORAGE_KEY);
    if (
      Array.isArray(saved) &&
      saved.length <= 50 &&
      saved.every((deck) => validDeck(deck) && !deck.builtIn && deck.id !== BUILT_IN.id) &&
      new Set(saved.map((deck) => deck.id)).size === saved.length
    ) {
      this.decksValue.set([structuredClone(BUILT_IN), ...saved]);
      this.invalidSavedDecks = false;
    } else {
      this.invalidSavedDecks = saved !== null || this.storage.has(DECK_STORAGE_KEY);
      if (this.invalidSavedDecks) this.storage.reportFailure();
    }
  }

  save(deck: Deck): void {
    const next = this.prepareSave(deck);
    this.decksValue.set(next);
    this.persist();
  }

  private prepareSave(deck: Deck): Deck[] {
    if (this.invalidSavedDecks) throw this.translation.error('errors.savedDecks');
    if (!validDeck(deck)) throw this.translation.error('errors.invalidDeck');
    if (deck.builtIn || deck.id === BUILT_IN.id)
      throw this.translation.error('errors.builtInChange');
    const existing = this.decksValue().filter((item) => item.id !== deck.id);
    if (existing.length >= 51) throw this.translation.error('errors.deckLimit');
    const next = [...existing, { ...structuredClone(deck), builtIn: false }];
    if (JSON.stringify(next.filter((item) => !item.builtIn)).length > MAX_STORAGE_CHARACTERS)
      throw this.translation.error('errors.collectionSize');
    return next;
  }

  delete(id: string): void {
    if (this.invalidSavedDecks) throw this.translation.error('errors.savedDecks');
    if (id === BUILT_IN.id) throw this.translation.error('errors.builtInDelete');
    this.decksValue.set(this.decksValue().filter((deck) => deck.id !== id));
    this.persist();
  }

  importJson(json: string, resolution?: ImportResolution): ImportResult {
    if (typeof json !== 'string' || json.length > 300_000)
      throw this.translation.error('errors.deckFileSize');
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      throw this.translation.error('errors.invalidJson');
    }
    if (!validDeck(value) || value.builtIn) throw this.translation.error('errors.deckFormat');
    this.assertImportStorageCurrent();
    const existing = this.decksValue().find((deck) => deck.id === value.id);
    if (!resolution && existing) {
      return { status: 'collision', existing: structuredClone(existing), incomingName: value.name };
    }
    if (resolution?.mode === 'replace') {
      if (!existing || JSON.stringify(existing) !== JSON.stringify(resolution.existing))
        throw this.translation.error('errors.deckChanged');
      if (existing.builtIn) throw this.translation.error('errors.builtInChange');
    }
    const id = resolution?.mode === 'copy' ? crypto.randomUUID() : value.id;
    if (resolution?.mode === 'copy' && this.decksValue().some((deck) => deck.id === id))
      throw this.translation.error('errors.deckIdCollision');
    const next = this.prepareSave({ ...value, id, builtIn: false, origin: 'import' });
    if (
      !this.storage.write(
        DECK_STORAGE_KEY,
        next.filter((deck) => !deck.builtIn),
      )
    )
      throw this.translation.error('errors.importStorage');
    this.decksValue.set(next);
    return { status: 'imported' };
  }

  exportJson(id: string): string {
    const deck = this.decksValue().find((item) => item.id === id);
    if (!deck) throw this.translation.error('errors.deckNotFound');
    // Exports are portable custom decks, including when based on the built-in deck.
    return JSON.stringify(
      {
        id: deck.builtIn ? crypto.randomUUID() : deck.id,
        name: deck.name,
        cards: deck.cards,
        ...(deck.origin ? { origin: deck.origin } : {}),
      },
      null,
      2,
    );
  }

  private assertImportStorageCurrent(): void {
    if (this.invalidSavedDecks) throw this.translation.error('errors.savedDecks');
    if (this.storage.failure()) throw this.translation.error('errors.importStorage');
    const saved = this.storage.read<unknown>(DECK_STORAGE_KEY);
    const hasSaved = saved === null && this.storage.has(DECK_STORAGE_KEY);
    if (this.storage.failure()) throw this.translation.error('errors.importStorage');
    if (hasSaved) throw this.translation.error('errors.savedDecks');
    if (
      JSON.stringify(saved ?? []) !==
      JSON.stringify(this.decksValue().filter((deck) => !deck.builtIn))
    )
      throw this.translation.error('errors.deckChanged');
  }

  private persist(): void {
    this.storage.write(
      DECK_STORAGE_KEY,
      this.decksValue().filter((deck) => !deck.builtIn),
    );
  }
}
