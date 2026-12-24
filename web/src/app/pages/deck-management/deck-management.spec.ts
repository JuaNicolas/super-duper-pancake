import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeckService } from '../../core/services/deck.service';
import { GameService } from '../../core/services/game.service';
import { createDeck, createTeams, prepareGame } from '../../testing/game-fixtures';
import { DeckManagement } from './deck-management';
import { provideTranslations } from '../../core/i18n/translation.service';
import { AnalyticsConsentService } from '../../core/services/analytics-consent.service';

describe('DeckManagement', () => {
  let fixture: ComponentFixture<DeckManagement>;
  let component: DeckManagement;
  let element: HTMLElement;
  let decks: DeckService;
  let game: GameService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [DeckManagement],
      providers: [provideRouter([]), ...provideTranslations()],
    });
    fixture = TestBed.createComponent(DeckManagement);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    decks = TestBed.inject(DeckService);
    game = TestBed.inject(GameService);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function upload(file?: File): Promise<HTMLInputElement> {
    const input = element.querySelector<HTMLInputElement>('#deck-file')!;
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
    Object.defineProperty(input, 'value', {
      value: file ? 'deck.json' : '',
      writable: true,
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    return input;
  }

  function mockDownload(): void {
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = vi.fn().mockReturnValue('blob:deck-download');
        static override revokeObjectURL = vi.fn();
      },
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  }

  it('tracks completed deck actions without names or contents, not failed saves', () => {
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    component.deckName = '';
    component.characters = 'Sensitive character';
    component.save();
    expect(track).not.toHaveBeenCalled();

    component.deckName = 'Sensitive deck';
    component.save();
    const saved = decks.decks().find((deck) => !deck.builtIn)!;
    component.edit(saved);
    component.save();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.delete(saved);
    expect(track.mock.calls).toEqual([
      ['deck_created'],
      ['deck_edit_started'],
      ['deck_updated'],
      ['deck_deleted'],
    ]);
  });

  it('tracks successful imports and exports and cancelled import conflicts', () => {
    const track = vi.spyOn(TestBed.inject(AnalyticsConsentService), 'track');
    component.json = JSON.stringify(createDeck(2));
    component.import();
    component.import();
    component.cancelImport();
    mockDownload();
    component.export(decks.decks().find((deck) => !deck.builtIn)!);
    expect(track.mock.calls).toEqual([
      ['deck_imported'],
      ['deck_import_cancelled'],
      ['deck_exported'],
    ]);
  });

  it('offers a return to deck selection only while choosing a deck', () => {
    game.newGame();
    game.setupTeams(createTeams());
    fixture.detectChanges();
    expect(element.querySelector('a')!.getAttribute('href')).toBe('/deck-selection');

    game.startGame(createDeck());
    fixture.detectChanges();

    expect(element.querySelector('a')).toBeNull();
  });

  it('saves trimmed form values, ignores blank lines, and clears the editor', async () => {
    const name = element.querySelector<HTMLInputElement>('input[name="deckName"]')!;
    const characters = element.querySelector<HTMLTextAreaElement>('textarea[name="characters"]')!;
    name.value = '  My cast  ';
    characters.value = '  Ada  \n\n Grace \n ';
    name.dispatchEvent(new Event('input'));
    characters.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    const saved = decks.decks().find((deck) => !deck.builtIn)!;
    expect(saved.name).toBe('My cast');
    expect(saved.cards.map((card) => card.name)).toEqual(['Ada', 'Grace']);
    expect(new Set(saved.cards.map((card) => card.id)).size).toBe(2);
    expect(name.value).toBe('');
    expect(characters.value).toBe('');
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Deck saved.');
  });

  it('preserves invalid editor input and shows an accessible error without saving', () => {
    component.deckName = 'Draft';
    component.characters = 'Ada\nada';

    component.save();
    fixture.detectChanges();

    expect(decks.decks().filter((deck) => !deck.builtIn)).toEqual([]);
    expect(component.deckName).toBe('Draft');
    expect(component.characters).toBe('Ada\nada');
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('Invalid deck');
    expect(element.querySelector('[role="status"]')).toBeNull();
  });

  it.each([true, false])('edits a built-in copy or a custom deck (built-in: %s)', (builtIn) => {
    if (!builtIn) decks.save(createDeck(2));
    const source = decks.decks().find((deck) => !!deck.builtIn === builtIn)!;
    const original = structuredClone(source);

    component.edit(source);
    fixture.detectChanges();
    expect(component.deckName).toBe(builtIn ? `${source.name} copy` : source.name);
    expect(component.characters.split('\n')).toEqual(source.cards.map((card) => card.name));
    expect(element.querySelector('form')!.parentElement!.querySelector('h2')!.textContent).toBe(
      builtIn ? 'Create a deck' : 'Edit deck',
    );
    component.deckName = 'Updated cast';
    component.characters = 'Updated character';
    component.save();

    const updated = decks.decks().find((deck) => deck.name === 'Updated cast')!;
    expect(updated.builtIn).toBe(false);
    expect(updated.cards.map((card) => card.name)).toEqual(['Updated character']);
    expect(updated.id === source.id).toBe(!builtIn);
    if (builtIn) expect(decks.decks().find((deck) => deck.id === source.id)).toEqual(original);
    expect(component.editingId).toBeNull();
  });

  it.each([false, true])(
    'respects deletion confirmation without altering an active game (confirmed: %s)',
    (confirmed) => {
      const deck = createDeck();
      decks.save(deck);
      prepareGame(game, deck);
      const before = structuredClone(game.state());
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(confirmed);
      fixture.detectChanges();
      const panels = element.querySelectorAll('.grid.two > .panel');
      expect(panels[0].textContent).not.toContain('Delete');

      Array.from(panels[1].querySelectorAll('button'))
        .find((button) => button.textContent?.trim() === 'Delete')!
        .click();
      fixture.detectChanges();

      expect(confirm).toHaveBeenCalledOnce();
      expect(decks.decks().some((item) => item.id === deck.id)).toBe(!confirmed);
      expect(game.state()).toEqual(before);
      expect(component.message()).toBe(confirmed ? 'Deck deleted.' : '');
    },
  );

  it('replaces a failed import alert with success when valid JSON is imported', () => {
    component.json = '{';
    component.import();
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('not valid JSON');
    expect(decks.decks()).toHaveLength(1);
    component.json = JSON.stringify(createDeck(2));
    fixture.detectChanges();

    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Import JSON')!
      .click();
    fixture.detectChanges();

    expect(decks.decks().find((deck) => deck.id === 'test-deck')!.cards).toHaveLength(2);
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Deck imported.');
  });

  it('keeps the existing deck until replacement is explicitly confirmed', () => {
    const original = createDeck(2);
    decks.save(original);
    component.json = JSON.stringify({ ...original, name: 'Incoming deck' });
    component.import();
    fixture.detectChanges();

    expect(
      element.querySelector('section[aria-label="Deck ID already exists"]')!.textContent,
    ).toContain(original.name);
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    component.resolveImport('replace');
    expect(decks.decks()[1].name).toBe(original.name);
    expect(component.pendingImport()).not.toBeNull();
    component.resolveImport('replace');
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining(original.name));
    expect(decks.decks()[1].name).toBe('Incoming deck');
    expect(component.pendingImport()).toBeNull();
  });

  it('keeps import provenance when editing an imported deck', () => {
    component.json = JSON.stringify(createDeck(2));
    component.import();
    component.edit(decks.decks()[1]);
    component.deckName = 'Edited import';
    component.save();
    expect(decks.decks()[1].origin).toBe('import');
  });

  it('offers only a copy or cancellation for a built-in ID collision', () => {
    const builtIn = decks.decks()[0];
    component.json = JSON.stringify({ id: builtIn.id, name: 'Incoming', cards: builtIn.cards });
    component.import();
    fixture.detectChanges();
    const collision = element.querySelector('section[aria-label="Deck ID already exists"]')!;
    expect(collision.textContent).toContain('built-in deck cannot be replaced');
    expect(collision.textContent).not.toContain('Replace existing deck');
    expect(collision.textContent).toContain('Import as copy');
    expect(collision.textContent).toContain('Cancel import');
  });

  it.each([1_000_000, 1_000_001])(
    'checks the file-size boundary before reading a %i-byte import',
    async (size) => {
      const json = JSON.stringify(createDeck(2));
      const file = new File([json], 'deck.json', { type: 'application/json' });
      const read = vi.fn().mockResolvedValue(json);
      Object.defineProperty(file, 'size', { value: size });
      Object.defineProperty(file, 'text', { value: read });

      const input = await upload(file);

      expect(input.value).toBe('');
      if (size === 1_000_000) {
        expect(read).toHaveBeenCalledOnce();
        expect(decks.decks()).toHaveLength(2);
        expect(component.json).toBe(json);
        expect(component.error()).toBe('');
      } else {
        expect(read).not.toHaveBeenCalled();
        expect(decks.decks()).toHaveLength(1);
        expect(element.querySelector('[role="alert"]')!.textContent).toContain('1 MB');
      }
    },
  );

  it('shows file-read failures and resets the picker without changing decks', async () => {
    const file = new File(['{}'], 'deck.json');
    Object.defineProperty(file, 'text', {
      value: vi.fn().mockRejectedValue(new Error('Read failed')),
    });
    component.json = 'Previous contents';

    const input = await upload(file);

    expect(input.value).toBe('');
    expect(component.json).toBe('Previous contents');
    expect(decks.decks()).toHaveLength(1);
    expect(element.querySelector('[role="alert"]')!.textContent).toContain(
      'Could not read the file.',
    );
  });

  it('does not import a file whose read finishes after the JSON was changed', async () => {
    let finishRead!: (value: string) => void;
    const read = new Promise<string>((resolve) => {
      finishRead = resolve;
    });
    const file = new File(['{}'], 'slow.json');
    Object.defineProperty(file, 'text', { value: () => read });
    const input = element.querySelector<HTMLInputElement>('#deck-file')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });

    input.dispatchEvent(new Event('change'));
    component.json = 'New draft';
    component.jsonChanged();
    finishRead(JSON.stringify(createDeck(2)));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.json).toBe('New draft');
    expect(decks.decks()).toHaveLength(1);
    expect(component.pendingImport()).toBeNull();
  });

  it('leaves existing JSON and decks untouched when the file picker is cancelled', async () => {
    component.json = JSON.stringify(createDeck(2));
    const before = structuredClone(decks.decks());

    await upload();

    expect(decks.decks()).toEqual(before);
    expect(component.json).toBe(JSON.stringify(createDeck(2)));
    expect(component.message()).toBe('');
    expect(component.error()).toBe('');
  });

  it('downloads portable JSON and revokes its temporary URL after the click', () => {
    const deck = createDeck(2);
    decks.save(deck);
    mockDownload();
    vi.useFakeTimers();
    const click = vi.mocked(HTMLAnchorElement.prototype.click);

    component.export(deck);
    fixture.detectChanges();

    expect(JSON.parse(component.json)).toEqual(deck);
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    expect(click.mock.instances[0]).toEqual(
      expect.objectContaining({
        download: 'party-cards-deck.json',
        href: 'blob:deck-download',
      }),
    );
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:deck-download');
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Deck exported.');
  });

  it('reports download failures instead of announcing success', () => {
    mockDownload();
    vi.mocked(URL.createObjectURL).mockImplementation(() => {
      throw new Error('Downloads unavailable');
    });

    component.export(decks.decks()[0]);
    fixture.detectChanges();

    expect(element.querySelector('[role="alert"]')!.textContent).toContain(
      'Deck operation failed.',
    );
    expect(element.querySelector('[role="status"]')).toBeNull();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  });
});
