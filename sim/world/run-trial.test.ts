import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content } from '../content/types.ts';
import { kill } from './combat.ts';
import { goThrough, openPortal, portalEndHere } from './portal.ts';
import { setOut } from './run-table.ts';
import { earnedMarks } from './run-temper.ts';
import type { MonsterState, World, WorldEvent } from './types.ts';

const content: Content = loadContent();
const CAVE: string = 'under_hall';

function descentWorld(seed: number = 6, bestDepth: number = 0): World {
  const world: World = worldIn(content, content.world.town, seed);
  world.player.level = content.runTable.minLevel;
  world.player.gold = 100000;
  world.player.waypoints.push(CAVE, 'storm_eye');
  world.player.visited.push(CAVE, 'storm_eye');
  world.run.bestDepth = bestDepth;
  world.run.clears = bestDepth;
  world.service = { kind: 'descent', owner: 'descent_table', anchor: { x: 0, z: 0 } };
  return world;
}

function groundGold(world: World): number {
  return world.ground.reduce((sum: number, ground): number => sum + (ground.content.kind === 'gold' ? ground.content.amount : 0), 0);
}

void test('clearing trial progress spawns a rare-leader Depth Warden from the zone, and killing it clears the Descent and unlocks the next Depth', (): void => {
  const world: World = descentWorld(12, 0);
  setOut(world, { zone: CAVE, depth: 1, pins: [] });
  assert.notEqual(world.runTrial, null);
  const trial = must(world.runTrial, 'trial');
  assert.equal(trial.depth, 1);
  assert.ok(trial.goal > 0);
  assert.equal(trial.wardenId, null);

  world.events = [];
  const initial: readonly MonsterState[] = world.monsters.slice();
  for (const monster of initial) {
    if (world.runTrial?.wardenId !== null) break;
    if (!monster.alive) continue;
    kill(world, monster, { x: 1, z: 0 });
  }

  assert.notEqual(trial.wardenId, null);
  const wardenEvent = world.events.find((event: WorldEvent): boolean => event.type === 'descent_warden');
  assert.notEqual(wardenEvent, undefined);
  const warden: MonsterState = must(world.monsters.find((monster: MonsterState): boolean => monster.id === trial.wardenId), 'warden');
  assert.equal(warden.alive, true);
  assert.equal(warden.aggro, true);
  assert.equal(warden.level, 60);
  const rank = must(warden.def.rank, 'warden rank');
  assert.equal(rank.id, 'rare');
  assert.equal(rank.leader, true);

  const goldBefore: number = groundGold(world);
  world.events = [];
  kill(world, warden, { x: 1, z: 0 });

  assert.equal(world.run.active, null);
  assert.equal(world.run.bestDepth, 1);
  assert.equal(world.run.clears, 1);
  assert.equal(trial.cleared, true);
  assert.ok(groundGold(world) > goldBefore);
  const ended = world.events.find((event: WorldEvent): event is Extract<WorldEvent, { readonly type: 'run_ended' }> => event.type === 'run_ended');
  assert.deepEqual(ended, {
    type: 'run_ended',
    zone: CAVE,
    depth: 1,
    end: 'cleared',
    unlockedDepth: 2,
    marksGained: earnedMarks(content.runTable.temper, 1, 1),
  });
});

void test('trial progress and spawned Depth Warden survive a Thread Home round trip', (): void => {
  const world: World = descentWorld(15, 0);
  setOut(world, { zone: CAVE, depth: 1, pins: [] });
  const trial = must(world.runTrial, 'trial');
  const killed: MonsterState[] = world.monsters.slice(0, 5);
  for (const monster of killed) kill(world, monster, { x: 1, z: 0 });
  const beforeProgress: number = trial.progress;
  assert.ok(beforeProgress > 0);

  openPortal(world, 2);
  goThrough(world, must(portalEndHere(world), 'to town'));
  assert.equal(world.zone.id, content.world.town);
  assert.equal(world.runTrial?.progress, beforeProgress);

  goThrough(world, must(portalEndHere(world), 'back to run'));
  assert.equal(world.zone.id, CAVE);
  assert.equal(must(world.runTrial, 'restored trial').progress, beforeProgress);
});

void test('items dropped in higher-depth Descents stay clamped to player maxLevel for server verification', (): void => {
  const world: World = descentWorld(21, 5);
  setOut(world, { zone: 'storm_eye', depth: 6, pins: [{ condition: 'marked', pick: null }] });
  assert.equal(world.monsters[0]?.level, 70);
  for (const monster of [...world.monsters].slice(0, 40)) {
    if (!monster.alive) continue;
    kill(world, monster, { x: 1, z: 0 });
  }
  const dropped = world.ground.filter((ground): boolean => ground.content.kind === 'item');
  for (const entry of dropped) {
    if (entry.content.kind === 'item') assert.ok(entry.content.item.level <= content.player.xp.maxLevel, `item level ${entry.content.item.level}`);
  }
});
