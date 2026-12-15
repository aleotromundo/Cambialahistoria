import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadContent } from '../../sim/content/content.ts';
import type { Content } from '../../sim/content/types.ts';
import { veiled } from '../../sim/identify.ts';
import { generateItem } from '../../sim/items.ts';
import { createRng } from '../../sim/rng.ts';
import type { ItemInstance } from '../../sim/world/types.ts';
import { must } from '../../test/support.ts';
import { matchesStashFilter, STASH_FILTERS } from './stash-panel.ts';

const content: Content = loadContent();

function make(base: string, rarity: string, level: number, uid: number): ItemInstance {
  return must(generateItem(content, createRng(uid), uid, level, base, rarity), `${base}/${rarity}`);
}

void test('matchesStashFilter filters by minimum rarity tier and multi-term text across name, slot, rarity and identified affixes', (): void => {
  const commonSword: ItemInstance = make('rusted_blade', 'common', 2, 10);
  const magicCharm: ItemInstance = make('gale_charm', 'magic', 4, 11);
  const rareSword: ItemInstance = make('stormsteel_sword', 'rare', 6, 12);
  const legendSword: ItemInstance = must(generateItem(content, createRng(13), 13, 12, null, 'stormtouched'), 'legendary');

  assert.equal(STASH_FILTERS.length, 4);
  assert.equal(matchesStashFilter(content, commonSword, '', 'all'), true);
  assert.equal(matchesStashFilter(content, commonSword, '', 'magic'), false);
  assert.equal(matchesStashFilter(content, magicCharm, '', 'magic'), true);
  assert.equal(matchesStashFilter(content, magicCharm, '', 'rare'), false);
  assert.equal(matchesStashFilter(content, rareSword, '', 'rare'), true);
  assert.equal(matchesStashFilter(content, rareSword, '', 'stormtouched'), false);
  assert.equal(matchesStashFilter(content, legendSword, '', 'stormtouched'), true);

  assert.equal(matchesStashFilter(content, magicCharm, 'charm magic', 'all'), true);
  assert.equal(matchesStashFilter(content, magicCharm, 'weapon', 'all'), false);
  assert.equal(matchesStashFilter(content, rareSword, 'weapon rare', 'all'), true);

  const affix = rareSword.affixes[0];
  assert.ok(affix !== undefined);
  const affixDef = must(content.affixes.get(affix.affix), 'affix def');
  assert.equal(matchesStashFilter(content, rareSword, affixDef.label, 'all'), true);

  const hiddenRare: ItemInstance = veiled(content, rareSword);
  assert.equal(matchesStashFilter(content, hiddenRare, affixDef.label, 'all'), false);
  assert.equal(matchesStashFilter(content, hiddenRare, 'rare weapon', 'all'), true);
});

void test('stash and inventory panel styles support search, rarity filters, sort and vendor quick-select', (): void => {
  const css: string = readFileSync(new URL('./stash-tools.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.stash-search'));
  assert.ok(css.includes('.stash-grid.filtering > .cell.dimmed'));
  assert.ok(css.includes('.trade-sort'));
  assert.ok(css.includes('.trade-quick'));
});
