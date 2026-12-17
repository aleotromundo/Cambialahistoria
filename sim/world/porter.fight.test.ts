import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import { distance, facingOf } from '../math.ts';
import type { Vec2 } from '../math.ts';
import { isWalkable, lineWalkable } from '../nav/grid.ts';
import { dropOnGround } from './ground.ts';
import { angleBetween } from './movement.ts';
import { porterFight, PORTER } from './porter.ts';
import { MAX_STEP, stepWorld } from './step.ts';
import type { ItemInstance, MonsterState, World } from './types.ts';

const content = loadContent();
const context = { now: 1, loot: { common: [], magic: [], rare: ['feet'] as const, stormtouched: [] } };

function besideHero(world: World, reach: number): Vec2 {
  const hero: Vec2 = world.player.pos;
  for (let turn: number = 0; turn < 16; turn += 1) {
    const angle: number = (turn / 16) * Math.PI * 2;
    const spot: Vec2 = { x: hero.x + Math.sin(angle) * reach, z: hero.z + Math.cos(angle) * reach };
    if (isWalkable(world.grid, spot.x, spot.z) && lineWalkable(world.grid, hero, spot)) return spot;
  }
  throw new Error('no room beside the hero');
}

function fight(world: World, monster: MonsterState, at: Vec2): void {
  monster.pos = { ...at };
  monster.aggro = true;
  monster.alive = true;
  world.player.life = world.player.maxLife;
  stepWorld(world, [], MAX_STEP, context);
}

void test('in a fight the porter stands back on the far side of the hero, watches the fight and still fetches the drops', (): void => {
  const world = worldIn(content, 'hall_of_time', 13);
  const monster: MonsterState = must(world.monsters[0], 'a monster');
  world.monsters = [monster];
  world.porterUntil = world.now + content.trade.porter.durationMs;
  stepWorld(world, [], MAX_STEP, context);
  const porter = must(world.porter, 'hired porter');
  const at: Vec2 = besideHero(world, 2);
  for (let tick: number = 0; tick < 120; tick += 1) fight(world, monster, at);
  const hero: Vec2 = world.player.pos;
  const apart: number = distance(porter.pos, hero);
  assert.ok(apart >= PORTER.standoffNear - PORTER.settle, `stood ${apart} m from the hero`);
  const toPorter: Vec2 = { x: porter.pos.x - hero.x, z: porter.pos.z - hero.z };
  const toMonster: Vec2 = { x: at.x - hero.x, z: at.z - hero.z };
  assert.ok(toPorter.x * toMonster.x + toPorter.z * toMonster.z < 0, 'stood on the far side from the monster');
  assert.equal(porter.motion, 'still');
  assert.ok(Math.abs(angleBetween(porter.facing, facingOf({ x: at.x - porter.pos.x, z: at.z - porter.pos.z }))) < 0.1, 'faced the monster');
  const item: ItemInstance = { uid: world.nextItemUid++, base: 'mudcaked_boots', rarity: 'rare', level: 9, affixes: [], ledger: null };
  const ground = dropOnGround(world, besideHero(world, 1), { kind: 'item', item });
  for (let tick: number = 0; tick < 150 && world.ground.includes(ground); tick += 1) fight(world, monster, at);
  assert.ok(!world.ground.includes(ground), 'fetched the drop mid-fight');
  assert.ok(world.satchel.some((held: ItemInstance | null): boolean => held?.uid === item.uid));
  for (let tick: number = 0; tick < 120; tick += 1) fight(world, monster, at);
  assert.ok(distance(porter.pos, world.player.pos) >= PORTER.standoffNear - PORTER.settle, 'went back to standing off');
});

void test('there is no fight spot without a roused monster near the hero', (): void => {
  const world = worldIn(content, 'hall_of_time', 13);
  world.porterUntil = world.now + content.trade.porter.durationMs;
  stepWorld(world, [], MAX_STEP, context);
  const porter = must(world.porter, 'hired porter');
  for (const monster of world.monsters) monster.aggro = false;
  assert.equal(porterFight(world, porter), null);
});
