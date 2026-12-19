import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import { distance } from '../math.ts';
import { stepNpcRoutine } from './npc-routine.ts';
import { walkNpc } from './npc-walk.ts';
import type { NpcState, World } from './types.ts';

const CONTENT = loadContent();

void test('a hideout routine with approachHero walks from across the zone to the hero', (): void => {
  const world: World = worldIn(CONTENT, 'hideout', 71);
  const npc: NpcState = must(world.npcs.find((candidate): boolean => candidate.routine !== null && candidate.routine.def.stops.some((stop): boolean => stop.approachHero !== undefined)), 'approach npc');
  const routine = must(npc.routine, 'routine');
  const index: number = must(routine.def.stops.findIndex((stop): boolean => stop.approachHero !== undefined), 'approach stop index');
  routine.stop = index;
  routine.remaining = null;
  routine.action = null;
  npc.route = [];
  npc.pos.x = 8;
  npc.pos.z = 34;
  const start: number = distance(npc.pos, world.player.pos);
  assert.ok(start > 10, 'starts far from the hero');

  for (let step = 0; step < 60 * 90; step += 1) {
    stepNpcRoutine(world.grid, world.player.pos, npc, routine, 1 / 60);
    walkNpc(npc, 1 / 60);
    if (routine.remaining !== null) break;
  }
  assert.ok(distance(npc.pos, world.player.pos) <= 3.6, 'arrives near the hero');
  assert.ok(npc.route.length === 0, 'finishes the walk');
});
