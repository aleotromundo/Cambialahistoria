import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ZoneExit } from '../content/types.ts';
import { loadContent } from '../content/content.ts';
import { must, worldIn } from '../../test/support.ts';
import { findExit, travelThrough } from './zones.ts';
import type { World } from './types.ts';

const CONTENT = loadContent();

function exit(world: World, id: string): ZoneExit {
  return must(findExit(world.zone, id), `${world.zone.id} exit ${id}`);
}

void test('entering Maljut keeps the woman and restores her on the way back', (): void => {
  const world = worldIn(CONTENT, 'hideout', 91);
  world.player.hero = 'woman';

  travelThrough(world, exit(world, 'maljut_hole'));
  assert.equal(world.zone.id, 'portal_world');
  assert.equal(world.player.hero, 'woman');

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
  assert.equal(world.player.hero, 'woman');
});
