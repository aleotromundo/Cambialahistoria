import assert from 'node:assert/strict';
import { test } from 'node:test';
import { worldIn } from '../../test/support.ts';
import { characterSheet } from '../character-sheet.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { ladderFigures } from '../ladder.ts';
import { toSave } from '../save.ts';
import { refreshPlayer } from './character.ts';
import { restoreDuelGear, wearDuelKit } from './duel-gear.ts';
import { handleCommand } from './player.ts';
import { availableMarks, clampTemper, earnedMarks, emptyTemper, spentMarks, temperMods } from './run-temper.ts';
import type { World } from './types.ts';

const content: Content = loadContent();

function tableWorld(bestDepth: number, clears: number): World {
  const world: World = worldIn(content, content.world.town, 4);
  world.player.level = 60;
  refreshPlayer(world);
  world.run.bestDepth = bestDepth;
  world.run.clears = clears;
  world.service = { kind: 'descent', owner: 'descent_table', anchor: { x: 0, z: 0 } };
  return world;
}

void test('earned marks grow from first-time depths and repeat clears up to the cap', (): void => {
  const def = content.runTable.temper;
  assert.equal(earnedMarks(def, 0, 0), 0);
  assert.equal(earnedMarks(def, 1, 1), 2);
  assert.equal(earnedMarks(def, 2, 3), 5);
  assert.equal(earnedMarks(def, 10, 50), def.maxMarks);
  assert.deepEqual(clampTemper(def, { edge: 9, ward: 8, pace: 5, fortune: 5 }, 12), { edge: 9, ward: 3, pace: 0, fortune: 0 });
});

void test('allocating, refunding, and resetting Storm Temper updates player stats, sheet, and ladder figures live', (): void => {
  const world: World = tableWorld(3, 4);
  const def = content.runTable.temper;
  assert.equal(availableMarks(def, world.run), 7);
  const lifeBefore: number = world.player.stats.maxLife;
  const critBefore: number = world.player.stats.critChance;
  const ladderBefore = ladderFigures(content, toSave(world));

  handleCommand(world, world.player, { type: 'temper', pillar: 'ward', delta: 1 });
  handleCommand(world, world.player, { type: 'temper', pillar: 'ward', delta: 1 });
  handleCommand(world, world.player, { type: 'temper', pillar: 'edge', delta: 1 });

  assert.equal(world.run.temper.ward, 2);
  assert.equal(world.run.temper.edge, 1);
  assert.equal(spentMarks(world.run.temper), 3);
  assert.equal(availableMarks(def, world.run), 4);
  assert.ok(world.player.stats.maxLife > lifeBefore);
  assert.ok(world.player.stats.critChance > critBefore);
  assert.ok(ladderFigures(content, toSave(world)).life > ladderBefore.life);

  const sheet = characterSheet(content, world.player, world.run.temper);
  assert.ok(sheet.bonuses.some((bonus): boolean => bonus.text.includes('Ward (2)')));

  handleCommand(world, world.player, { type: 'temper', pillar: 'ward', delta: -1 });
  assert.equal(world.run.temper.ward, 1);

  handleCommand(world, world.player, { type: 'temper_reset' });
  assert.deepEqual(world.run.temper, emptyTemper());
  assert.equal(world.player.stats.maxLife, lifeBefore);
});

void test('Storm Temper requires the Descent Table and is set aside during standard-gear duels', (): void => {
  const world: World = tableWorld(4, 4);
  handleCommand(world, world.player, { type: 'temper', pillar: 'ward', delta: 1 });
  handleCommand(world, world.player, { type: 'temper', pillar: 'ward', delta: 1 });
  assert.ok(temperMods(content.runTable.temper, world.run.temper).length > 0);
  const withTemper: number = world.player.stats.stormResist;
  assert.ok(withTemper > 0);

  world.service = null;
  handleCommand(world, world.player, { type: 'temper', pillar: 'edge', delta: 1 });
  assert.equal(world.run.temper.edge, 0);

  const baseline: World = tableWorld(4, 4);
  wearDuelKit(baseline);
  const duelBaseResist: number = baseline.player.stats.stormResist;

  wearDuelKit(world);
  assert.equal(world.player.stats.stormResist, duelBaseResist);
  restoreDuelGear(world);
  assert.equal(world.player.stats.stormResist, withTemper);
});
