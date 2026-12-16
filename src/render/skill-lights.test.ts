import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IUniform } from 'three';
import { Color, ShaderLib } from 'three';
import { offset, run, shapeArena, SHAPE_DT } from '../../test/shape-support.ts';
import { faceAt } from '../../test/facing-support.ts';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import { refreshPlayer } from '../../sim/world/character.ts';
import { stepWorld } from '../../sim/world/step.ts';
import type { AreaState, World } from '../../sim/world/types.ts';
import { buildSkillLightLut, clearSkillLights, collectSkillLights, SKILL_LIGHT_FRAGMENT_BODY, SKILL_LIGHT_FRAGMENT_HEAD, SKILL_LIGHT_UNIFORMS, SKILL_LIGHTS, skillLightFalloff, syncSkillLights } from './skill-lights.ts';
import { patchZoneLightShader } from './zone-light-bake.ts';

void test('skill bounce-light GLSL passes unsafeGlsl and splices cleanly into patchZoneLightShader', (): void => {
  assert.deepEqual(unsafeGlsl(SKILL_LIGHT_FRAGMENT_HEAD), []);
  assert.deepEqual(unsafeGlsl(SKILL_LIGHT_FRAGMENT_BODY), []);
  const shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, IUniform> } = {
    vertexShader: ShaderLib.physical.vertexShader,
    fragmentShader: ShaderLib.physical.fragmentShader,
    uniforms: {},
  };
  patchZoneLightShader(shader);
  assert.ok(shader.fragmentShader.includes('uSkillLightLut'));
  assert.ok(shader.fragmentShader.includes('uSkillLightCount'));
  assert.equal(shader.uniforms['uSkillLightLut'], SKILL_LIGHT_UNIFORMS.uSkillLightLut);
});

void test('precomputed radial skill-light falloff LUT starts at 1, decreases monotonically, and reaches 0 at the edge', (): void => {
  assert.equal(skillLightFalloff(0), 1);
  assert.equal(skillLightFalloff(1), 0);
  let previous: number = 1;
  for (let step: number = 1; step <= 20; step += 1) {
    const next: number = skillLightFalloff(step / 20);
    assert.ok(next <= previous && next >= 0);
    previous = next;
  }
  const lut = buildSkillLightLut(32);
  const raw = lut.image.data;
  assert.ok(raw !== null);
  assert.equal(raw[0], 255);
  assert.equal(raw[(32 - 1) * 4], 0);
});

void test('collectSkillLights captures Hearth Aura, Ember Swift flight, Flashover birds, and spread Firewall segments', (): void => {
  const world: World = shapeArena([]);
  world.player.bar = ['hearth_aura', 'ember_swift', 'flashover'];
  refreshPlayer(world);
  world.player.mana = world.player.stats.maxMana;
  run(world, 0.8, [{ type: 'skill', slot: 0, aim: offset(1, 0), targetId: null }]);
  stepWorld(world, [{ type: 'hold', slot: 1, down: true }, { type: 'skill', slot: 1, aim: offset(25, 0), targetId: null }], SHAPE_DT);
  run(world, 0.45);
  const walls: AreaState[] = world.areas.filter((area: AreaState): boolean => area.skill.id === 'firewall_segment');
  assert.ok(walls.length >= 2);
  const lights = collectSkillLights(world, SKILL_LIGHTS.slots);
  assert.ok(lights.some((light): boolean => light.color === '#ff9a3a'), 'Hearth Aura bounce light');
  assert.ok(lights.some((light): boolean => light.radius === SKILL_LIGHTS.flightRadius && light.color === '#ffae42'), 'Ember Swift flight light');
  assert.ok(lights.some((light): boolean => walls.some((wall: AreaState): boolean => Math.hypot(light.x - (wall.pos.x + wall.toward.x * wall.reach * 0.5), light.z - (wall.pos.z + wall.toward.z * wall.reach * 0.5)) < 1e-4)), 'Firewall segment bounce light');
  assert.ok(lights.every((light): boolean => light.strength > 0 && light.radius > 0));
  const count: number = syncSkillLights(world, (hex: string): Color => new Color(hex));
  assert.equal(count, lights.length);
  assert.equal(SKILL_LIGHT_UNIFORMS.uSkillLightCount.value, lights.length);
  assert.equal(collectSkillLights(world, 0).length, 0);
  assert.equal(collectSkillLights(world, 1).length, 1);
  assert.equal(collectSkillLights(world, 2).length, 2);
  assert.ok(collectSkillLights(world, SKILL_LIGHTS.mobileSlots).length <= SKILL_LIGHTS.mobileSlots);

  stepWorld(world, [{ type: 'hold', slot: 1, down: false }], SHAPE_DT);
  const shotAim = offset(-10, 0);
  faceAt(world.player, shotAim);
  world.player.mana = world.player.stats.maxMana;
  run(world, 0.25, [{ type: 'skill', slot: 2, aim: shotAim, targetId: null }]);
  assert.ok(world.projectiles.length > 0);
  const withBirds = collectSkillLights(world, SKILL_LIGHTS.slots);
  assert.ok(withBirds.some((light): boolean => light.radius === SKILL_LIGHTS.birdRadius && light.color === '#ffae42'), 'Flashover firebird light');
  clearSkillLights();
  assert.equal(SKILL_LIGHT_UNIFORMS.uSkillLightCount.value, 0);
});
