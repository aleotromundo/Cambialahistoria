import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MonsterRank, PackRankDef, RankScale } from '../../sim/content/rank-types.ts';
import { NAME_PLATES, namePlateOf, plateWanted } from './name-plates.ts';
import type { PlateWatch } from './name-plates.ts';

const SCALE: RankScale = { life: 1, damage: 1, xp: 1, itemChance: 1, gold: 1, items: 0, floor: null, mods: 0, size: 1 };

function rankDef(id: string, leads: boolean): PackRankDef {
  return { id, name: id, color: '#ffffff', aura: null, look: null, chance: null, members: SCALE, leader: leads ? SCALE : null };
}

const RANKS: readonly PackRankDef[] = [rankDef('normal', false), rankDef('magic', false), rankDef('rare', true)];

function rank(id: string, leader: boolean): MonsterRank {
  return { id, name: id, color: '#f1d06b', aura: null, leader, title: leader ? 'Grim Warden' : null, xp: 1, items: 0, floor: null, size: 1, look: null };
}

function watch(changes: Partial<PlateWatch>): PlateWatch {
  return { alive: true, yielded: false, aggro: false, life: 10, maxLife: 10, pos: { x: 0, z: 0 }, hidden: false, ...changes };
}

void test('plain and magic monsters carry no name', (): void => {
  assert.equal(namePlateOf({ name: 'Skeleton', boss: false, rank: null }, RANKS), null);
  assert.equal(namePlateOf({ name: 'Skeleton', boss: false, rank: rank('magic', false) }, RANKS), null);
});

void test('a plain monster shows its name when pointed at, but not when hidden', (): void => {
  assert.deepEqual(namePlateOf({ name: 'Skeleton', boss: false, rank: null }, RANKS, true), { name: 'Skeleton', color: NAME_PLATES.targetColor, major: false });
  assert.equal(plateWanted(watch({ pos: { x: NAME_PLATES.reach + 5, z: 0 } }), { x: 0, z: 0 }, NAME_PLATES.reach, true), true);
  assert.equal(plateWanted(watch({ hidden: true }), { x: 0, z: 0 }, NAME_PLATES.reach, true), false);
});

void test('a rare pack names its members in the rank colour, its leader larger', (): void => {
  assert.deepEqual(namePlateOf({ name: 'Skeleton', boss: false, rank: rank('rare', false) }, RANKS), { name: 'Skeleton', color: '#f1d06b', major: false });
  assert.deepEqual(namePlateOf({ name: 'Grim Warden', boss: false, rank: rank('rare', true) }, RANKS), { name: 'Grim Warden', color: '#f1d06b', major: true });
});

void test('a boss always carries its name', (): void => {
  assert.deepEqual(namePlateOf({ name: 'Reeve', boss: true, rank: null }, RANKS), { name: 'Reeve', color: NAME_PLATES.bossColor, major: true });
});

void test('a name shows when the monster is near or in the fight', (): void => {
  const hero = { x: 0, z: 0 };
  assert.equal(plateWanted(watch({ pos: { x: NAME_PLATES.reach - 1, z: 0 } }), hero), true);
  assert.equal(plateWanted(watch({ pos: { x: NAME_PLATES.reach + 5, z: 0 } }), hero), false);
  assert.equal(plateWanted(watch({ pos: { x: 40, z: 0 }, aggro: true }), hero), true);
  assert.equal(plateWanted(watch({ pos: { x: 40, z: 0 }, life: 4 }), hero), true);
});

void test('a hidden or lying-in-wait monster does not give itself away', (): void => {
  assert.equal(plateWanted(watch({ hidden: true }), { x: 0, z: 0 }), false);
  assert.equal(plateWanted(watch({ hidden: true, aggro: true }), { x: 0, z: 0 }), true);
});

void test('a name fades on death and on yielding', (): void => {
  assert.equal(plateWanted(watch({ alive: false, aggro: true }), { x: 0, z: 0 }), false);
  assert.equal(plateWanted(watch({ yielded: true, aggro: true }), { x: 0, z: 0 }), false);
});
