import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group } from 'three';
import { offset, run, shapeArena } from '../../test/shape-support.ts';
import { must } from '../../test/support.ts';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import type { AreaState, World } from '../../sim/world/types.ts';
import { createFireAura, FIRE_AURA, FIRE_AURA_MOTE_FRAGMENT, FIRE_AURA_MOTE_VERTEX, FIRE_AURA_VEIL_FRAGMENT, FIRE_AURA_VEIL_VERTEX, fireAuraBreath, isFireAura } from './fire-aura.ts';

void test('all fire aura shaders pass unsafeGlsl checks', (): void => {
  assert.deepEqual(unsafeGlsl(FIRE_AURA_VEIL_VERTEX), []);
  assert.deepEqual(unsafeGlsl(FIRE_AURA_VEIL_FRAGMENT), []);
  assert.deepEqual(unsafeGlsl(FIRE_AURA_MOTE_VERTEX), []);
  assert.deepEqual(unsafeGlsl(FIRE_AURA_MOTE_FRAGMENT), []);
});

void test('isFireAura identifies fire caster auras and rejects storm auras and ground fire patches', (): void => {
  const hearthWorld: World = shapeArena(['hearth_aura']);
  run(hearthWorld, 0.8, [{ type: 'skill', slot: 0, aim: offset(1, 0), targetId: null }]);
  const hearth: AreaState = must(hearthWorld.areas[0], 'hearth aura');
  assert.equal(isFireAura(hearth), true);

  const stormWorld: World = shapeArena(['static_field']);
  run(stormWorld, 0.8, [{ type: 'skill', slot: 0, aim: offset(1, 0), targetId: null }]);
  const storm: AreaState = must(stormWorld.areas[0], 'static field');
  assert.equal(isFireAura(storm), false);

  const bankedWorld: World = shapeArena(['banked_fire']);
  run(bankedWorld, 0.8, [{ type: 'skill', slot: 0, aim: offset(1, 0), targetId: null }]);
  const banked: AreaState = must(bankedWorld.areas[0], 'banked fire');
  assert.equal(isFireAura(banked), false);

  const nonArea: AreaState = { ...hearth, skill: must(hearthWorld.content.skills.get('flashover'), 'flashover') };
  assert.equal(isFireAura(nonArea), false);
});

void test('fire aura eases smoothly in, breathes, follows the hero, and fades to zero on release', (): void => {
  const parent: Group = new Group();
  const aura = createFireAura(7, new Color('#ff9a3a'), (): number => 0.5);
  parent.add(aura.group);
  aura.moveTo(4, -2);
  aura.update(1 / 60, 0.02);
  assert.ok(aura.strength > 0 && aura.strength < 0.2);
  for (let frame: number = 0; frame < 120; frame += 1) aura.update(1 / 60, frame / 60);
  assert.ok(aura.strength > 0.95);
  assert.ok(fireAuraBreath(0) <= 1 && fireAuraBreath(0.5) >= 1 - FIRE_AURA.breathDepth - 1e-6);
  aura.moveTo(9, 3);
  assert.equal(aura.group.children[0]?.position.x, 9);
  assert.equal(aura.group.children[1]?.position.z, 3);
  aura.setTarget(0);
  for (let frame: number = 0; frame < 180; frame += 1) aura.update(1 / 60, 2 + frame / 60);
  assert.equal(aura.strength, 0);
  aura.dispose();
  assert.equal(parent.children.length, 0);
});
