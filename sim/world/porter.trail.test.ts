import assert from 'node:assert/strict';
import { test } from 'node:test';
import { must, worldIn } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import { distance } from '../math.ts';
import { angleBetween } from './movement.ts';
import type { PorterSteering } from './porter.ts';
import { MAX_STEP, stepWorld } from './step.ts';

const content = loadContent();
const gap: number = content.trade.porter.followGap;

void test('a porter trails a running hero in a smooth line at its follow gap and leaves the movement model out of it', (): void => {
  const world = worldIn(content, 'hall_of_time', 13);
  world.monsters = [];
  world.porterUntil = world.now + content.trade.porter.durationMs;
  let steered: number = 0;
  const steerPorter: PorterSteering = (): void => {
    steered += 1;
  };
  const context = { now: 1, loot: { common: [], magic: [], rare: [], stormtouched: [] }, steerPorter };
  stepWorld(world, [{ type: 'move', dest: { x: 76, z: 44 }, held: false }], MAX_STEP, context);
  const porter = must(world.porter, 'hired porter');
  const gaps: number[] = [];
  let reversals: number = 0;
  let turning: number = 0;
  let facing: number = porter.facing;
  let seconds: number = 0;
  for (let tick: number = 0; tick < 400; tick += 1) {
    world.monsters = [];
    stepWorld(world, [], MAX_STEP, context);
    const turn: number = angleBetween(facing, porter.facing);
    facing = porter.facing;
    if (!world.player.moving || tick < 60) continue;
    seconds += MAX_STEP;
    gaps.push(distance(porter.pos, world.player.pos));
    const sign: number = Math.abs(turn) > 0.02 ? Math.sign(turn) : 0;
    if (sign !== 0 && turning !== 0 && sign !== turning) reversals += 1;
    if (sign !== 0) turning = sign;
  }
  gaps.sort((one: number, other: number): number => one - other);
  const middle: number = must(gaps[gaps.length >> 1], 'trailed the hero');
  assert.ok(seconds > 4, `ran for ${seconds} s`);
  assert.equal(steered, 0);
  assert.ok(reversals / seconds < 0.5, `weaved ${reversals} times in ${seconds} s`);
  assert.ok(middle > gap * 0.85 && middle < gap * 1.3, `trailed at ${middle} m`);
  assert.ok(must(gaps[0], 'closest') > gap * 0.7, `came within ${gaps[0]} m`);
});
