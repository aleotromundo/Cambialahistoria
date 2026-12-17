import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group, Mesh, Points, ShaderMaterial } from 'three';
import type { Object3D } from 'three';
import { ARENA_CENTRE, arena } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import type { TailwindTier } from '../../sim/content/tailwind-types.ts';
import type { World } from '../../sim/world/types.ts';
import type { HeroAura } from './hero-aura.ts';
import { HERO_AURA, auraTarget, breath, createHeroAura } from './hero-aura.ts';

const STEP: number = 1 / 60;

interface Glow {
  readonly strength: number;
  readonly x: number;
  readonly color: Color | null;
}

function glows(parent: Object3D): Glow[] {
  const found: Glow[] = [];
  parent.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh) && !(object instanceof Points)) return;
    const material: unknown = object.material;
    if (!(material instanceof ShaderMaterial)) return;
    const strength: unknown = material.uniforms['uStrength']?.value;
    const centre: unknown = material.uniforms['uCentre']?.value;
    const color: unknown = material.uniforms['uColor']?.value;
    const x: number = object instanceof Points && typeof centre === 'object' && centre !== null && 'x' in centre && typeof centre.x === 'number' ? centre.x : object.position.x;
    if (typeof strength === 'number') found.push({ strength, x, color: color instanceof Color ? color : null });
  });
  return found;
}

function run(look: HeroAura, world: World, frames: number, from: number): number {
  let time: number = from;
  for (let frame: number = 0; frame < frames; frame += 1) {
    time += STEP;
    look.update(STEP, time, world);
  }
  return time;
}

function motes(parent: Object3D): Glow {
  return must(glows(parent).find((glow: Glow): boolean => glow.color !== null), 'motes');
}

function streak(world: World, tier: number): void {
  world.player.tailwind = { ...world.player.tailwind, tier };
}

void test('the aura is the kill streak: nothing at rest, and it grows with each Tailwind tier', (): void => {
  const world: World = arena(3);
  const tiers: readonly TailwindTier[] = world.content.tailwind.tiers;
  assert.ok(tiers.length >= 2);
  assert.deepEqual(auraTarget(world), { share: 0, color: null });
  let last: number = 0;
  for (let tier: number = 1; tier <= tiers.length; tier += 1) {
    streak(world, tier);
    const target = auraTarget(world);
    assert.equal(target.color, must(tiers[tier - 1], 'tier').color);
    assert.ok(target.share > last && target.share <= 1, `tier ${tier} grows`);
    last = target.share;
  }
  assert.equal(last, 1);
  world.player.alive = false;
  assert.equal(auraTarget(world).share, 0);
});

void test('the aura breathes gently and never goes out', (): void => {
  for (let time: number = 0; time < 4; time += 0.05) {
    const level: number = breath(time);
    assert.ok(level <= 1 && level >= 1 - HERO_AURA.breathDepth - 1e-9);
  }
});

void test('standing calm the hero shows no aura and lays no ground light', (): void => {
  const world: World = arena(3);
  const parent: Group = new Group();
  run(createHeroAura(parent), world, 120, 0);
  assert.deepEqual(glows(parent).map((glow: Glow): number => glow.strength), [0]);
});

void test('a rising streak eases the aura in, it follows the hero, takes each tier colour without a jump, and fades when the streak ends', (): void => {
  const world: World = arena(3);
  const tiers: readonly TailwindTier[] = world.content.tailwind.tiers;
  const parent: Group = new Group();
  const look: HeroAura = createHeroAura(parent, (): number => 0.5);
  streak(world, 1);
  let time: number = run(look, world, 1, 0);
  assert.ok(motes(parent).strength < auraTarget(world).share * 0.2, 'eases in');
  time = run(look, world, 240, time);
  const low: number = motes(parent).strength;
  assert.ok(Math.abs(low - auraTarget(world).share) < 0.02);
  assert.equal(glows(parent).length, 2);
  streak(world, tiers.length);
  const before: Color = must(motes(parent).color, 'colour').clone();
  time = run(look, world, 1, time);
  const top: Color = new Color(must(tiers[tiers.length - 1], 'top').color);
  const after: Color = must(motes(parent).color, 'colour');
  assert.ok(!after.equals(top) && !after.equals(before), 'the colour moves toward the new tier, not in one frame');
  time = run(look, world, 240, time);
  assert.ok(motes(parent).strength > low);
  world.player.pos = { x: ARENA_CENTRE.x + 2, z: ARENA_CENTRE.z };
  time = run(look, world, 1, time);
  for (const glow of glows(parent)) assert.equal(glow.x, ARENA_CENTRE.x + 2);
  streak(world, 0);
  run(look, world, 300, time);
  for (const glow of glows(parent)) assert.ok(glow.strength < 0.01, `faded to ${glow.strength}`);
});
