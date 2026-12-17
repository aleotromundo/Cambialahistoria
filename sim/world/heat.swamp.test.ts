import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arena, ARENA_CENTRE, ARENA_CONTENT, place } from '../../test/arena-support.ts';
import { must } from '../../test/support.ts';
import { loadContent } from '../content/content.ts';
import type { Content, SkillDef, SurfaceDef, SurfaceHeat } from '../content/types.ts';
import { stepHeat } from './heat.ts';
import type { MonsterState, World } from './types.ts';

const content: Content = loadContent();
const venom: SkillDef = { ...must(ARENA_CONTENT.skills.get('fire_burst'), 'fire_burst'), id: 'test_venom', burn: { kind: 'venom', duration: 1, tick: 0.5, share: 0.25 } };
const floor: SurfaceDef = must(ARENA_CONTENT.surfaces.get('cave_floor'), 'cave_floor');
const swamp: SurfaceDef = { ...floor, id: 'test_swamp', heat: { skill: venom.id, lifeShare: 0.03, hurtsMonsters: false } };
const SWAMP_CONTENT: Content = {
  ...ARENA_CONTENT,
  skills: new Map<string, SkillDef>([...ARENA_CONTENT.skills, [venom.id, venom]]),
  surfaces: new Map<string, SurfaceDef>([...ARENA_CONTENT.surfaces, [swamp.id, swamp]]),
};

function swampArena(): World {
  const world: World = arena(3, SWAMP_CONTENT);
  const tile: string = must(Object.keys(world.zone.floors)[0], 'floor tile');
  world.zone = { ...world.zone, floors: { ...world.zone.floors, [tile]: swamp.id } };
  return world;
}

void test('ground that spares monsters poisons the hero who wades in and leaves the monsters beside them untouched', (): void => {
  const world: World = swampArena();
  const native: MonsterState = place(world, 'test_shambler', { x: ARENA_CENTRE.x + 3, z: ARENA_CENTRE.z });
  stepHeat(world);
  assert.equal(must(world.player.burn, 'hero poisoned').source, venom.id);
  assert.equal(native.burn, null);
});

void test('the shipped poison swamp is walkable, slows the wader, spares its own monsters and takes one to three percent of life a second', (): void => {
  const surface: SurfaceDef = must(content.surfaces.get('poison_swamp'), 'poison_swamp');
  assert.equal(surface.blocks, false);
  assert.ok(surface.pace < 1 && surface.pace >= 0.7);
  const heat: SurfaceHeat = must(surface.heat ?? undefined, 'swamp heat');
  assert.equal(heat.hurtsMonsters, false);
  const skill: SkillDef = must(content.skills.get(heat.skill), heat.skill);
  const burn = must(skill.burn ?? undefined, `${heat.skill} burn`);
  assert.equal(burn.kind, 'venom');
  for (const life of [400, 1300, 2600]) {
    const perSecond: number = Math.max(1, Math.round(life * heat.lifeShare * burn.share)) / burn.tick / life;
    assert.ok(perSecond >= 0.01 && perSecond <= 0.03, `${life} life loses ${perSecond} a second`);
  }
});
