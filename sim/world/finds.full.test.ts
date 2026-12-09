import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { generateItem } from '../items.ts';
import { createRng } from '../rng.ts';
import { dropOnGround } from './ground.ts';
import { pickUp } from './finds.ts';
import type { GroundItem, ItemInstance, World } from './types.ts';

const content: Content = loadContent();

function blade(uid: number): ItemInstance {
  return must(generateItem(content, createRng(uid), uid, 1, 'rusted_blade', 'common'), 'blade');
}

void test('a find picked up with a full legacy-size pack is added in a new slot', (): void => {
  const world: World = worldIn(content, content.world.town, 5);
  world.player.inventory.fill(blade(910));
  const ground: GroundItem = dropOnGround(world, world.player.pos, { kind: 'item', item: blade(911) });
  ground.age = 4;
  world.player.pos = { x: ground.pos.x + 0.6, z: ground.pos.z };
  world.events = [];
  pickUp(world, ground);
  assert.ok(!world.ground.includes(ground));
  assert.equal(world.player.inventory.at(-1)?.uid, 911);
  assert.ok(world.events.some((event): boolean => event.type === 'pickup' && event.ground.id === ground.id));
});

void test('a find that fits is taken, not tossed back', (): void => {
  const world: World = worldIn(content, content.world.town, 6);
  const ground: GroundItem = dropOnGround(world, world.player.pos, { kind: 'item', item: blade(912) });
  ground.age = 4;
  pickUp(world, ground);
  assert.ok(!world.ground.includes(ground));
});
