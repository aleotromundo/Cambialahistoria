import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from './content.ts';
import { monsterTraits } from './parse-combat.ts';

void test('monsterTraits reads optional shed rate and rejects negative values', (): void => {
  assert.equal(monsterTraits({ faction: 'f' }, 'm').shed, 0);
  assert.equal(monsterTraits({ faction: 'f', shed: 14 }, 'm').shed, 14);
  assert.throws((): void => {
    monsterTraits({ faction: 'f', shed: -2 }, 'm');
  }, /zero or more/);
});

void test('stormcaller_rival in shipped content sets a positive shed rate', (): void => {
  const rival = loadContent().monsters.get('stormcaller_rival');
  assert.ok(rival !== undefined);
  assert.ok(rival.shed > 0);
});
