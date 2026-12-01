import { readFile } from 'node:fs/promises';
import { test, expect } from '../fixtures/test';
import { createDeck, DECKS_KEY } from '../data/factories';

test('lists the built-in deck without allowing deletion', async ({ decks }) => {
  await decks.goto();
  await expect(decks.panel('Party classics')).toContainText('70 characters');
  await expect(decks.panel('Party classics').getByRole('button', { name: 'Delete' })).toHaveCount(
    0,
  );
});

test('creates, edits and deletes a custom deck persistently', async ({ decks, page }) => {
  const deck = createDeck();
  await decks.goto();
  await decks.create(deck);
  await page.reload();
  await decks.panel(deck.name).getByRole('button', { name: 'Edit', exact: true }).click();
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
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toContain('Updated cast');
    await dialog.accept();
  });
  await decks.panel('Updated cast').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Deck deleted.');
  await page.reload();
  await expect(decks.panel('Updated cast')).toHaveCount(0);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DECKS_KEY)).toEqual(
    [],
  );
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
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(deck);
  expect(JSON.parse(await decks.json.inputValue())).toEqual(deck);
  await page.reload();
  await expect(decks.panel(deck.name)).toBeVisible();
});

test('imports pasted JSON and rejects malformed input without losing decks', async ({
  decks,
  page,
}) => {
  await decks.goto();
  const deck = createDeck();
  await decks.importJson(deck);
  await decks.json.fill('{invalid');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The deck file is not valid JSON.');
  await expect(decks.panel(deck.name)).toBeVisible();
});
