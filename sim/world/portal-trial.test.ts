import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContent } from '../content/content.ts';
import type { Content, ZoneExit } from '../content/types.ts';
import { toSave } from '../save.ts';
import { findExit, travelThrough } from './zones.ts';
import type { World } from './types.ts';
import { must, worldIn } from '../../test/support.ts';

const CONTENT: Content = loadContent();

function exit(world: World, id: string): ZoneExit {
  return must(findExit(world.zone, id), `${world.zone.id} exit ${id}`);
}

void test('Maljut temporarily shows a bare common man and restores the original character on return', (): void => {
  const world: World = worldIn(CONTENT, 'hideout', 77);
  const hero: string = world.player.hero;
  const equipped = { ...world.player.equipped };
  const inventory = [...world.player.inventory];
  const life: number = world.player.life;
  const mana: number = world.player.mana;

  travelThrough(world, exit(world, 'maljut_hole'));

  assert.equal(world.zone.id, 'portal_world');
  assert.equal(world.player.hero, 'man');
  assert.ok(Object.values(world.player.equipped).every((item): boolean => item === null));
  assert.ok(world.player.inventory.every((item): boolean => item === null));
  assert.notEqual(world.portalTrial, null);
  const safeSave = toSave(world);
  assert.equal(safeSave.zone, 'hideout');
  assert.equal(safeSave.hero, hero);
  assert.deepEqual(safeSave.equipped, equipped);

  world.player.flags = {
    ...world.player.flags,
    portal_crown_found: 'yes',
    portal_groundbreaker_found: 'yes',
    portal_rainmaker_found: 'yes',
    portal_quietshot_found: 'yes',
    portal_mist_treader_found: 'yes',
  };
  travelThrough(world, exit(world, 'hideout'));

  assert.equal(world.zone.id, 'hideout');
  assert.equal(world.portalTrial, null);
  assert.equal(world.player.hero, hero);
  assert.deepEqual(world.player.equipped, equipped);
  assert.deepEqual(world.player.inventory, inventory);
  assert.equal(world.player.life, Math.min(life, world.player.maxLife));
  assert.equal(world.player.mana, Math.min(mana, world.player.stats.maxMana));
});
