import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MALHUT_SCROLL_ITEM, MALHUT_WELCOME_ID } from './malhut-welcome.ts';

void test('the Maljut inscription belongs to the collectible scroll', (): void => {
  assert.equal(MALHUT_WELCOME_ID, 'malhut_welcome');
  assert.equal(MALHUT_SCROLL_ITEM, 'malhut_scroll');
});

void test('the content book keeps the complete nine-line inscription', async (): Promise<void> => {
  const { loadContent } = await import('../../sim/content/content.ts');
  const book = loadContent().books.get(MALHUT_WELCOME_ID);
  const lines: readonly string[] = book?.pages[0]?.lines ?? [];
  assert.equal(book?.title, 'Maljut');
  assert.equal(book?.pages[0]?.voice, MALHUT_WELCOME_ID);
  assert.equal(lines.filter((line: string): boolean => line.length > 0).length, 9);
  assert.match(lines.at(-1) ?? '', /toda esperanza/);
});

void test('the Maljut inscription has no attribution line', async (): Promise<void> => {
  const { loadContent } = await import('../../sim/content/content.ts');
  const book = loadContent().books.get(MALHUT_WELCOME_ID);
  assert.equal(book?.pages[0]?.address, '');
  assert.equal(book?.pages[0]?.unnamed, '');
});

void test('the scroll is the first Maljut encounter followed by five objects', async (): Promise<void> => {
  const { loadContent } = await import('../../sim/content/content.ts');
  const zone = loadContent().zones.get('portal_world');
  const encounters = zone?.void?.encounters ?? [];
  assert.equal(encounters.length, 6);
  assert.equal(encounters[0]?.find.type, 'item');
  assert.equal(encounters[0]?.find.type === 'item' ? encounters[0].find.item : null, MALHUT_SCROLL_ITEM);
  assert.deepEqual(encounters.slice(1).map((entry) => entry.find.type === 'item' ? entry.find.item : entry.find.type), [
    'rusted_blade',
    'worn_crossbow',
    'traveller_trousers',
    'traveller_coat',
    'traveller_boots',
  ]);
});
