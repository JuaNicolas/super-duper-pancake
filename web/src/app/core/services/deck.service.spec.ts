import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Deck } from '../models/game.models';
import { DECK_STORAGE_KEY, DeckService } from './deck.service';
import { MAX_STORAGE_CHARACTERS, StorageService } from './storage.service';
import { createDeck } from '../../testing/game-fixtures';
import { provideTranslations } from '../i18n/translation.service';

describe('DeckService', () => {
  let service: DeckService;
  const deck = createDeck(1, { id: 'custom', name: 'My deck' });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [...provideTranslations()] });
    service = TestBed.inject(DeckService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('includes a varied built-in deck and protects it from editing and deletion', () => {
    const builtIn = service.decks()[0];
    expect(builtIn.builtIn).toBe(true);
    expect(builtIn.cards.length).toBeGreaterThanOrEqual(50);
    expect(new Set(builtIn.cards.map((card) => card.name)).size).toBe(builtIn.cards.length);
    expect(() => service.delete(builtIn.id)).toThrow();
    expect(() => service.save({ ...builtIn, builtIn: false })).toThrow();
  });

  it('upserts and deletes custom decks, persists and round-trips exports', () => {
    service.save(deck);
    service.save({ ...deck, name: 'Updated' });
    expect(service.decks()).toHaveLength(2);
    const exported = service.exportJson(deck.id);
    service.delete(deck.id);
    expect(service.decks()).toHaveLength(1);
    service.importJson(exported);
    const restored = TestBed.runInInjectionContext(() => new DeckService());
    expect(restored.decks()[1].name).toBe('Updated');
    expect(() => service.exportJson('missing')).toThrow();
  });

  it('exports built-in decks as importable custom decks with new IDs', () => {
    const exportId = '00000000-0000-4000-8000-000000000001';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(exportId);
    const original = structuredClone(service.decks()[0]);

    const exported = service.exportJson(service.decks()[0].id);
    service.importJson(exported);

    expect(service.decks()).toHaveLength(2);
    expect(service.decks()[1].builtIn).toBe(false);
    expect(service.decks()[1].id).toBe(exportId);
    expect(service.decks()[1].cards).toEqual(original.cards);
    expect(service.decks()[1].origin).toBe('import');
    expect(service.decks()[0]).toEqual(original);
  });

  it.each([
    'not JSON',
    'null',
    '[]',
    '{}',
    JSON.stringify({ ...deck, name: ' ' }),
    JSON.stringify({ ...deck, builtIn: 'false' }),
    JSON.stringify({ ...deck, builtIn: true }),
    JSON.stringify({ ...deck, origin: 'other' }),
    JSON.stringify({ ...deck, cards: [] }),
    JSON.stringify({ ...deck, cards: [deck.cards[0], deck.cards[0]] }),
    JSON.stringify({
      ...deck,
      cards: [deck.cards[0], { id: 'two', name: ` ${deck.cards[0].name.toUpperCase()} ` }],
    }),
    JSON.stringify({ ...deck, cards: [{ id: 'one', name: 'a'.repeat(121) }] }),
    JSON.stringify({ ...deck, cards: [{ id: 'one', name: {} }] }),
    JSON.stringify({ ...deck, cards: [{ id: 'one', name: 'Valid', payload: {} }] }),
    JSON.stringify({ ...deck, extra: 'not accepted' }),
    '{"id":"custom","name":"Bad","cards":[{"id":"one","name":"One"}],"__proto__":{"polluted":true}}',
    ' '.repeat(300_001),
    JSON.stringify({
      ...deck,
      cards: Array.from({ length: 1001 }, (_, i) => ({ id: `c${i}`, name: `Name ${i}` })),
    }),
  ])('rejects unsafe or malformed imports without changing decks (%#)', (json) => {
    expect(() => service.importJson(json)).toThrow();
    expect(service.decks()).toHaveLength(1);
    expect(Object.prototype).not.toHaveProperty('polluted');
  });

  it('detects a collision without changing live or persisted decks', () => {
    service.save(deck);
    const saved = localStorage.getItem(DECK_STORAGE_KEY);
    const incoming = { ...deck, name: 'Incoming' };
    expect(service.importJson(JSON.stringify(incoming))).toEqual({
      status: 'collision',
      existing: { ...deck, builtIn: false },
      incomingName: incoming.name,
    });
    expect(service.decks()[1]).toEqual({ ...deck, builtIn: false });
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
  });

  it('imports a collision as a new independent copy and preserves its data after reload', () => {
    service.save(deck);
    const id = '00000000-0000-4000-8000-000000000001';
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(id);
    const incoming = { ...deck, name: 'Incoming', cards: [{ id: 'one', name: 'New' }] };
    service.importJson(JSON.stringify(incoming), { mode: 'copy' });
    const restored = TestBed.runInInjectionContext(() => new DeckService());
    expect(restored.decks().find((item) => item.id === deck.id)).toEqual({
      ...deck,
      builtIn: false,
    });
    expect(restored.decks().find((item) => item.id === id)).toEqual({
      ...incoming,
      id,
      builtIn: false,
      origin: 'import',
    });
    expect(JSON.parse(restored.exportJson(id))).toEqual({ ...incoming, id, origin: 'import' });
  });

  it('replaces only the explicitly confirmed, unchanged custom deck', () => {
    service.save(deck);
    const incoming = { ...deck, name: 'Incoming' };
    const result = service.importJson(JSON.stringify(incoming));
    if (result.status !== 'collision') throw new Error('Expected collision');
    service.importJson(JSON.stringify(incoming), { mode: 'replace', existing: result.existing });
    const restored = TestBed.runInInjectionContext(() => new DeckService());
    expect(restored.decks()[1]).toEqual({ ...incoming, builtIn: false, origin: 'import' });
  });

  it('refuses replacement if the confirmed deck was changed or removed', () => {
    service.save(deck);
    const result = service.importJson(JSON.stringify({ ...deck, name: 'Incoming' }));
    if (result.status !== 'collision') throw new Error('Expected collision');
    service.save({ ...deck, name: 'Updated meanwhile' });
    const saved = localStorage.getItem(DECK_STORAGE_KEY);
    expect(() =>
      service.importJson(JSON.stringify(deck), { mode: 'replace', existing: result.existing }),
    ).toThrow('changed');
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
    service.delete(deck.id);
    expect(() =>
      service.importJson(JSON.stringify(deck), { mode: 'replace', existing: result.existing }),
    ).toThrow('changed');
  });

  it('permits a copy but never replacement of the built-in deck', () => {
    const builtIn = structuredClone(service.decks()[0]);
    const json = JSON.stringify({ id: builtIn.id, name: 'Imported', cards: deck.cards });
    const result = service.importJson(json);
    if (result.status !== 'collision') throw new Error('Expected collision');
    expect(() =>
      service.importJson(json, { mode: 'replace', existing: result.existing }),
    ).toThrow();
    service.importJson(json, { mode: 'copy' });
    expect(service.decks()[0]).toEqual(builtIn);
    expect(service.decks()[1].origin).toBe('import');
  });

  it('rejects a generated copy ID that is already in use', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const existing = { ...deck, id };
    service.save(existing);
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(id);
    const before = localStorage.getItem(DECK_STORAGE_KEY);
    expect(() => service.importJson(JSON.stringify(existing), { mode: 'copy' })).toThrow('unique');
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(before);
  });

  it('refuses imports when another tab changed the saved collection', () => {
    service.save(deck);
    const other = { ...deck, name: 'Another tab', builtIn: false };
    localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify([other]));
    expect(() => service.importJson(JSON.stringify({ ...deck, id: 'new' }))).toThrow('changed');
    expect(JSON.parse(localStorage.getItem(DECK_STORAGE_KEY)!)).toEqual([other]);
  });

  it('does not alter live or persisted decks when an import write fails', () => {
    service.save(deck);
    const previous = structuredClone(service.decks());
    const saved = localStorage.getItem(DECK_STORAGE_KEY);
    const collision = service.importJson(JSON.stringify(deck));
    if (collision.status !== 'collision') throw new Error('Expected collision');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
    expect(() =>
      service.importJson(JSON.stringify(deck), { mode: 'replace', existing: collision.existing }),
    ).toThrow('could not be saved');
    expect(service.decks()).toEqual(previous);
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
  });

  it('does not import when browser storage cannot be read even if writes still work', () => {
    service.save(deck);
    const saved = localStorage.getItem(DECK_STORAGE_KEY);
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Read blocked', 'SecurityError');
    });
    expect(() => service.importJson(JSON.stringify({ ...deck, id: 'new' }))).toThrow(
      'could not be saved',
    );
    getItem.mockRestore();
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
    expect(service.decks()[1].id).toBe(deck.id);
  });

  it('preserves invalid stored decks and prevents replacing them', () => {
    const storage = TestBed.inject(StorageService);
    const saved = [{ ...deck, id: service.decks()[0].id }];
    storage.write(DECK_STORAGE_KEY, saved);
    const restored = TestBed.runInInjectionContext(() => new DeckService());
    expect(restored.decks()).toHaveLength(1);
    expect(storage.read(DECK_STORAGE_KEY)).toEqual(saved);
    expect(() => restored.save(deck)).toThrow();
    expect(() => restored.delete(deck.id)).toThrow();
  });

  it('bounds the number of custom decks while allowing updates at capacity', () => {
    for (let index = 0; index < 50; index++) service.save({ ...deck, id: `deck-${index}` });
    expect(() => service.save(deck)).toThrow('at most 50');
    expect(() => service.save({ ...deck, id: 'deck-0', name: 'Updated' })).not.toThrow();
  });

  it('rejects a collision copy at capacity but allows a confirmed replacement', () => {
    for (let index = 0; index < 50; index++) service.save({ ...deck, id: `deck-${index}` });
    const incoming = { ...deck, id: 'deck-0', name: 'Incoming' };
    const json = JSON.stringify(incoming);
    const collision = service.importJson(json);
    if (collision.status !== 'collision') throw new Error('Expected collision');
    const previous = localStorage.getItem(DECK_STORAGE_KEY);
    expect(() => service.importJson(json, { mode: 'copy' })).toThrow('at most 50');
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(previous);
    service.importJson(json, { mode: 'replace', existing: collision.existing });
    expect(service.decks()).toHaveLength(51);
    expect(service.decks().find((item) => item.id === incoming.id)?.name).toBe('Incoming');
  });

  it.each(['save', 'import'])(
    'preserves saved and live decks when %s exceeds the collection size cap',
    (method) => {
      const largeDeck: Deck = {
        id: 'large',
        name: 'Large valid deck',
        cards: Array.from({ length: 1000 }, (_, index) => ({
          id: `card-${index}`.padEnd(100, 'x'),
          name: `Character ${index}`.padEnd(120, 'x'),
        })),
      };
      service.save(deck);
      for (let index = 0; index < 8; index++) {
        service.save({ ...largeDeck, id: `large-${index}` });
      }
      const previous = service.decks();
      const saved = localStorage.getItem(DECK_STORAGE_KEY)!;
      expect(saved.length).toBeLessThanOrEqual(MAX_STORAGE_CHARACTERS);
      const candidate = { ...largeDeck, id: 'one-too-many' };
      expect(JSON.stringify(candidate).length).toBeLessThan(300_000);
      expect(JSON.stringify([...JSON.parse(saved), candidate]).length).toBeGreaterThan(
        MAX_STORAGE_CHARACTERS,
      );
      expect(() =>
        method === 'save' ? service.save(candidate) : service.importJson(JSON.stringify(candidate)),
      ).toThrow('too large');
      expect(service.decks()).toBe(previous);
      expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
      expect(() => service.save({ ...largeDeck, id: deck.id })).toThrow('too large');
      expect(service.decks()).toBe(previous);
      expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
      const restored = TestBed.runInInjectionContext(() => new DeckService());
      expect(restored.decks()).toEqual(previous);
    },
  );

  it.each([
    { reason: 'an empty deck', candidate: { ...deck, cards: [] } },
    { reason: 'a custom deck claiming built-in status', candidate: { ...deck, builtIn: true } },
  ])('rejects $reason on save without overwriting existing decks', ({ candidate }) => {
    service.save(deck);
    const previous = structuredClone(service.decks());
    const saved = localStorage.getItem(DECK_STORAGE_KEY);

    expect(() => service.save(candidate)).toThrow();

    expect(service.decks()).toEqual(previous);
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBe(saved);
  });

  it('takes an independent snapshot of the deck supplied by an editor', () => {
    const source = createDeck(2, { id: 'editor' });
    const expected = structuredClone(source);
    service.save(source);

    source.name = 'Changed outside the service';
    source.cards[0].id = 'replacement';
    source.cards[0].name = 'Changed character';
    source.cards.push({ id: 'extra', name: 'Another character' });

    expect(service.decks()[1]).toEqual({ ...expected, builtIn: false });
    const restored = TestBed.runInInjectionContext(() => new DeckService());
    expect(restored.decks()).toEqual(service.decks());
  });

  it.each([
    { reason: 'a non-array record', stored: { decks: [deck] } },
    { reason: 'duplicate deck IDs', stored: [deck, { ...deck, name: 'Other deck' }] },
    { reason: 'an empty deck', stored: [{ ...deck, cards: [] }] },
    { reason: 'a built-in flag on a custom deck', stored: [{ ...deck, builtIn: true }] },
    {
      reason: 'too many custom decks',
      stored: Array.from({ length: 51 }, (_, index) => ({ ...deck, id: `stored-${index}` })),
    },
  ])('preserves stored collections containing $reason', ({ stored }) => {
    const storage = TestBed.inject(StorageService);
    storage.write(DECK_STORAGE_KEY, stored);

    const restored = TestBed.runInInjectionContext(() => new DeckService());

    expect(restored.decks()).toHaveLength(1);
    expect(restored.decks()[0].builtIn).toBe(true);
    expect(storage.read(DECK_STORAGE_KEY)).toEqual(stored);
  });

  it('keeps a draft usable in memory when the browser refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });

    service.save(deck);
    const exported: unknown = JSON.parse(service.exportJson(deck.id));

    expect(exported).toEqual(deck);
    expect(service.decks()[1]).toEqual({ ...deck, builtIn: false });
    expect(localStorage.getItem(DECK_STORAGE_KEY)).toBeNull();
    service.delete(deck.id);
    expect(service.decks()).toHaveLength(1);
  });
});
