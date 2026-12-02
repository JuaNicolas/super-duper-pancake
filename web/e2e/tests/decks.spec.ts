import { readFile } from 'node:fs/promises';
import { test, expect } from '../fixtures/test';
import { createDeck, DECKS_KEY } from '../data/factories';
import { readGame } from '../utils/storage';

test('creates and edits a custom deck, plays it, then deletes the source without losing the game', async ({
  decks,
  home,
  teams,
  game,
  page,
}) => {
  const deck = createDeck();
  await decks.goto();
  await decks.create(deck);
  await page.reload();
  await decks
    .panel(deck.name)
    .getByRole('button', { name: `Edit: ${deck.name}`, exact: true })
    .click();
  await expect(decks.characters).toHaveValue(deck.cards.map((card) => card.name).join('\n'));
  await decks.name.fill('Updated cast');
  await decks.characters.fill(
    [...deck.cards.map((card) => card.name), 'Extra character'].join('\n'),
  );
  await decks.save();
  await expect(decks.panel(deck.name)).toHaveCount(0);
  await expect(decks.panel('Updated cast')).toContainText('51 characters');
  await page.reload();
  await expect(decks.panel('Updated cast')).toBeVisible();
  await home.goto();
  await home.startNewGame();
  await teams.createTeams();
  await teams.startGame('Updated cast');
  const saved = await readGame(page);
  expect(saved.deck).toHaveLength(50);
  expect(
    saved.deck.every((card) =>
      [...deck.cards.map((source) => source.name), 'Extra character'].includes(card.name),
    ),
  ).toBe(true);
  await decks.goto();
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('Updated cast');
    await dialog.accept();
  });
  await decks
    .panel('Updated cast')
    .getByRole('button', { name: 'Delete: Updated cast', exact: true })
    .click();
  await expect(page.getByRole('status')).toHaveText('Deck deleted.');
  await page.reload();
  await expect(decks.panel('Updated cast')).toHaveCount(0);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY)).toEqual(
    [],
  );
  expect(await readGame(page)).toEqual(saved);
  await home.goto();
  await page.getByRole('link', { name: 'Resume saved game', exact: true }).click();
  await game.startTurn();
  expect(saved.deck.map((card) => card.name)).toContain((await game.card.textContent())?.trim());
});

test('imports a JSON file and exports a portable deck', async ({ decks, page }, testInfo) => {
  const deck = createDeck(50, { id: 'imported-cast', name: 'Imported cast' });
  await decks.goto();
  await page.getByLabel('Import deck JSON file (up to 1 MB)', { exact: true }).setInputFiles({
    name: 'cast.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(deck)),
  });
  await expect(page.getByRole('status')).toHaveText('Deck imported.');
  await expect(decks.panel(deck.name)).toBeVisible();
  const downloading = page.waitForEvent('download');
  await decks.panel(deck.name).getByRole('button', { name: 'Export JSON' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('party-cards-deck.json');
  const path = testInfo.outputPath('exported-deck.json');
  await download.saveAs(path);
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ ...deck, origin: 'import' });
  expect(JSON.parse(await decks.json.inputValue())).toEqual({ ...deck, origin: 'import' });
  await page.reload();
  await expect(decks.panel(deck.name)).toBeVisible();
  await expect(decks.panel(deck.name)).toContainText('Imported');
});

test.describe('import collisions', () => {
  const original = createDeck(2, { id: 'existing-id', name: 'Existing deck' });
  const incoming = createDeck(3, { id: original.id, name: 'Incoming deck' });
  test.use({ savedDecks: [original] });

  test('cancel and copy preserve the existing deck, including after reload', async ({
    decks,
    page,
  }) => {
    await decks.goto();
    await page.getByLabel('Import deck JSON file (up to 1 MB)').setInputFiles({
      name: 'collision.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(incoming)),
    });
    const choices = page.getByRole('region', { name: 'Deck ID already exists' });
    await expect(choices).toContainText('Existing deck');
    await choices.getByRole('button', { name: 'Cancel import' }).click();
    await expect(choices).toBeHidden();
    await page.reload();
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY)).toEqual(
      [original],
    );

    await decks.json.fill(JSON.stringify(incoming));
    await page.getByRole('button', { name: 'Import JSON' }).click();
    await choices.getByRole('button', { name: 'Import as copy' }).click();
    await expect(page.getByRole('status')).toHaveText('Deck imported.');
    await page.reload();
    await expect(decks.panel(original.name)).toBeVisible();
    await expect(decks.panel(incoming.name)).toContainText('Imported');
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY);
    expect(stored).toHaveLength(2);
    expect(stored[0]).toEqual(original);
    expect(stored[1]).toEqual({
      ...incoming,
      id: expect.any(String),
      builtIn: false,
      origin: 'import',
    });
    expect(stored[1].id).not.toBe(original.id);
    expect(stored[1].id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
  });

  test('replacement requires confirmation and survives reload; malformed imports change nothing', async ({
    decks,
    page,
  }) => {
    await decks.goto();
    await decks.json.fill(JSON.stringify({ ...incoming, cards: [] }));
    await page.getByRole('button', { name: 'Import JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('invalid format');
    await expect(decks.panel(original.name)).toBeVisible();
    await decks.json.fill(JSON.stringify(incoming));
    await page.getByRole('button', { name: 'Import JSON' }).click();
    const choices = page.getByRole('region', { name: 'Deck ID already exists' });
    await expect(choices).toContainText(original.name);
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain(original.name);
      await dialog.dismiss();
    });
    await choices.getByRole('button', { name: 'Replace existing deck' }).click();
    await expect(decks.panel(original.name)).toBeVisible();
    page.once('dialog', async (dialog) => {
      expect(dialog.message()).toContain(original.name);
      await dialog.accept();
    });
    await choices.getByRole('button', { name: 'Replace existing deck' }).click();
    await expect(page.getByRole('status')).toHaveText('Deck imported.');
    await page.reload();
    await expect(decks.panel(original.name)).toHaveCount(0);
    await expect(decks.panel(incoming.name)).toContainText('Imported');
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY)).toEqual(
      [{ ...incoming, builtIn: false, origin: 'import' }],
    );
  });

  test('refuses to import into a stale collection changed in another tab', async ({
    decks,
    page,
    context,
  }) => {
    await decks.goto();
    const otherTab = await context.newPage();
    await otherTab.goto('/decks');
    await otherTab.evaluate(({ key, items }) => localStorage.setItem(key, JSON.stringify(items)), {
      key: DECKS_KEY,
      items: [original, { ...incoming, id: 'another-id' }],
    });
    await decks.json.fill(JSON.stringify(incoming));
    await page.getByRole('button', { name: 'Import JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('collection changed');
    await otherTab.close();
    await page.reload();
    await expect(decks.panel(original.name)).toBeVisible();
    await expect(decks.panel(incoming.name)).toBeVisible();
  });
});
