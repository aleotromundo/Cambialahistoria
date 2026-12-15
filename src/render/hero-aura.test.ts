import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, Points, ShaderMaterial } from 'three';
import type { Object3D } from 'three';
import { ARENA_CENTRE, ARENA_CONTENT, arena } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import type { BossPresence, HeroDef } from '../../sim/content/types.ts';
import type { World } from '../../sim/world/types.ts';
import { HERO_AURA, auraOf, breath, createHeroAura } from './hero-aura.ts';

const STEP: number = 1 / 60;

interface Glow {
  readonly strength: number;
  readonly x: number;
}

function glows(parent: Object3D): Glow[] {
  const found: Glow[] = [];
  parent.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh) && !(object instanceof Points)) return;
    const material: unknown = object.material;
    if (!(material instanceof ShaderMaterial)) return;
    const strength: unknown = material.uniforms['uStrength']?.value;
    const centre: unknown = material.uniforms['uCentre']?.value;
    const x: number = object instanceof Points && typeof centre === 'object' && centre !== null && 'x' in centre && typeof centre.x === 'number' ? centre.x : object.position.x;
    if (typeof strength === 'number') found.push({ strength, x });
  });
  return found;
}

function run(look: ReturnType<typeof createHeroAura>, world: World, frames: number, from: number): number {
  let time: number = from;
  for (let frame: number = 0; frame < frames; frame += 1) {
    time += STEP;
    look.update(STEP, time, world);
  }
  return time;
}

void test('every hero wears an aura of their own colour', (): void => {
  const colours: Set<string> = new Set<string>();
  for (const hero of ARENA_CONTENT.player.heroes) {
    const aura: BossPresence = must(hero.aura, `${hero.id} aura`);
    assert.ok(aura.glow > 0 && aura.glow <= 1);
    colours.add(aura.color);
  }
  assert.equal(colours.size, ARENA_CONTENT.player.heroes.length);
});

void test('the aura breathes gently and never goes out', (): void => {
  for (let time: number = 0; time < 4; time += 0.05) {
    const level: number = breath(time);
    assert.ok(level <= 1 && level >= 1 - HERO_AURA.breathDepth - 1e-9);
  }
});

void test('the hero stands in a glow and a ring of motes that ease in, follow them, and fade when they fall', (): void => {
  const world: World = arena(3);
  const aura: BossPresence = must(auraOf(world), 'aura');
  const parent: Group = new Group();
  const look = createHeroAura(parent, (): number => 0.5);
  let time: number = run(look, world, 1, 0);
  const first: Glow[] = glows(parent);
  assert.equal(first.length, 2);
  for (const glow of first) assert.ok(glow.strength < aura.glow, 'eases in');
  time = run(look, world, 180, time);
  for (const glow of glows(parent)) assert.ok(glow.strength > aura.glow * (1 - HERO_AURA.breathDepth) * 0.9, `lit at ${glow.strength}`);
  world.player.pos = { x: ARENA_CENTRE.x + 2, z: ARENA_CENTRE.z };
  time = run(look, world, 1, time);
  for (const glow of glows(parent)) assert.equal(glow.x, ARENA_CENTRE.x + 2);
  world.player.alive = false;
  run(look, world, 240, time);
  for (const glow of glows(parent)) assert.ok(glow.strength < 0.01, `faded to ${glow.strength}`);
});

void test('a hero with no aura lights nothing', (): void => {
  const bare: HeroDef[] = ARENA_CONTENT.player.heroes.map((hero: HeroDef): HeroDef => ({ ...hero, aura: null }));
  const world: World = arena(3, { ...ARENA_CONTENT, player: { ...ARENA_CONTENT.player, hero: { ...ARENA_CONTENT.player.hero, aura: null }, heroes: bare } });
  const parent: Group = new Group();
  const look = createHeroAura(parent);
  run(look, world, 60, 0);
  assert.ok(glows(parent).every((glow: Glow): boolean => glow.strength === 0));
});

void test('a hero change with a wider aura redraws the glow at the new radius without dropping its light', (): void => {
  const world: World = arena(3);
  const parent: Group = new Group();
  const look = createHeroAura(parent, (): number => 0.5);
  const time: number = run(look, world, 120, 0);
  const before: number = radiusOf(parent);
  const lit: number = must(glows(parent).find((glow: Glow): boolean => glow.strength > 0), 'lit').strength;
  const current: HeroDef = must(ARENA_CONTENT.player.heroes.find((hero: HeroDef): boolean => hero.id === world.player.hero) ?? ARENA_CONTENT.player.hero, 'hero');
  const wide: BossPresence = { ...must(current.aura, 'aura'), radius: before + 1 };
  const widened: World = arena(3, { ...ARENA_CONTENT, player: { ...ARENA_CONTENT.player, hero: { ...ARENA_CONTENT.player.hero, aura: wide }, heroes: ARENA_CONTENT.player.heroes.map((hero: HeroDef): HeroDef => Object.assign({}, hero, { aura: wide })) } });
  run(look, widened, 1, time);
  assert.equal(radiusOf(parent), before + 1);
  let meshes: number = 0;
  parent.traverse((object: Object3D): void => { if (object instanceof Mesh) meshes += 1; });
  assert.equal(meshes, 1);
  assert.ok(must(glows(parent).find((glow: Glow): boolean => glow.strength > 0), 'still lit').strength > lit * 0.5);
});

function radiusOf(parent: Object3D): number {
  let radius: number = 0;
  parent.traverse((object: Object3D): void => {
    if (!(object instanceof Mesh) || !(object.material instanceof ShaderMaterial)) return;
    const value: unknown = object.material.uniforms['uRadius']?.value;
    if (typeof value === 'number') radius = value;
  });
  return radius;
}
