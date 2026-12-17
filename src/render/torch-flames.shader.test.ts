import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, InstancedBufferGeometry, Scene, Vector3 } from 'three';
import { loadContent } from '../../sim/content/content.ts';
import type { Content, PropDef } from '../../sim/content/types.ts';
import { unsafeGlsl } from '../../test/glsl-support.ts';
import type { BurstOptions } from './particles.ts';
import { COAL_FRAGMENT, COAL_VERTEX, createTorchFlames, FLAME_FRAGMENT, FLAME_VERTEX, flameProfile, TORCH_FLAMES } from './torch-flames.ts';
import type { FlameProfile, FlameSite, TorchFlames } from './torch-flames.ts';

function mustProp(content: Content, id: string): PropDef {
  const def: PropDef | undefined = content.props.get(id);
  assert.ok(def !== undefined, `missing prop ${id}`);
  return def;
}

function mustFlameProfile(content: Content, id: string): FlameProfile {
  const def: PropDef = mustProp(content, id);
  assert.ok(def.light !== null && def.light.form === 'flame', `expected flame light on ${id}`);
  return flameProfile(def, def.light);
}

void test('all flame and coal shaders pass unsafeGlsl checks', (): void => {
  assert.deepEqual(unsafeGlsl(FLAME_VERTEX), []);
  assert.deepEqual(unsafeGlsl(FLAME_FRAGMENT), []);
  assert.deepEqual(unsafeGlsl(COAL_VERTEX), []);
  assert.deepEqual(unsafeGlsl(COAL_FRAGMENT), []);
});

void test('flameProfile classifies hearths, braziers, torches, and enclosed lanterns from real prop definitions', (): void => {
  const content: Content = loadContent();
  const campfire: FlameProfile = mustFlameProfile(content, 'campfire_wide');
  const caveFire: FlameProfile = mustFlameProfile(content, 'cave_fire');
  const caveEmbers: FlameProfile = mustFlameProfile(content, 'cave_embers');
  const brazier: FlameProfile = mustFlameProfile(content, 'brazier');
  const hallBrazier: FlameProfile = mustFlameProfile(content, 'hall_brazier');
  const wallTorch: FlameProfile = mustFlameProfile(content, 'torch');
  const postLantern: FlameProfile = mustFlameProfile(content, 'post_lantern_lit_wide');
  const caveLantern: FlameProfile = mustFlameProfile(content, 'cave_lantern');
  const candles: FlameProfile = mustFlameProfile(content, 'descent_table');

  assert.equal(campfire.kind, 'hearth');
  assert.ok(campfire.coal > 0.6 && campfire.scale > 1.1);
  assert.equal(caveFire.kind, 'hearth');
  assert.ok(caveFire.coal > 0.5 && caveFire.scale > 0.9);
  assert.equal(caveEmbers.kind, 'hearth');
  assert.ok(caveEmbers.coal > 0.3 && caveEmbers.scale < campfire.scale);
  assert.equal(brazier.kind, 'brazier');
  assert.equal(hallBrazier.kind, 'brazier');
  assert.ok(brazier.coal > 0.25 && hallBrazier.coal > 0.25);
  assert.equal(wallTorch.kind, 'brazier');
  assert.equal(wallTorch.coal, 0);
  assert.equal(postLantern.kind, 'lantern');
  assert.equal(postLantern.coal, 0);
  assert.ok(postLantern.scale < brazier.scale);
  assert.equal(caveLantern.kind, 'lantern');
  assert.equal(caveLantern.coal, 0);
  assert.equal(candles.kind, 'lantern');
  assert.equal(candles.coal, 0);
});

void test('brazier keeps the 2.04 world light height after switching to flame form', (): void => {
  const content: Content = loadContent();
  const brazier: PropDef = mustProp(content, 'brazier');
  assert.ok(brazier.light !== null && brazier.light.form === 'flame');
  assert.ok(Math.abs(brazier.light.height + brazier.light.lift - 2.04) < 1e-6);
});

void test('createTorchFlames builds instanced flame tongues and coal beds, disposes on rebuild, and caps spark bursts', (): void => {
  const scene: Scene = new Scene();
  let sparks: number = 0;
  const torches: TorchFlames = createTorchFlames(scene, new Color('#ff8a2e'), (_x: number, _y: number, _z: number, _color: Color, count: number, _overrides: Partial<BurstOptions>): void => {
    sparks += count;
  });
  assert.equal(torches.flames.visible, false);
  assert.equal(torches.beds.visible, false);

  const sites: FlameSite[] = [
    { point: new Vector3(24, 0.45, 20), color: new Color('#ff8a3a'), kind: 'hearth', scale: 1.26, coal: 0.77, bedDrop: 0.18 },
    { point: new Vector3(17.5, 1.26, 11.5), color: new Color('#ffae60'), kind: 'brazier', scale: 0.92, coal: 0.34, bedDrop: -0.02 },
    { point: new Vector3(13, 2.4, 18.3), color: new Color('#ffc070'), kind: 'lantern', scale: 0.35, coal: 0, bedDrop: 0 },
  ];
  torches.place(sites);
  assert.equal(torches.flames.visible, true);
  assert.equal(torches.beds.visible, true);
  assert.ok(torches.flames.geometry instanceof InstancedBufferGeometry);
  assert.ok(torches.beds.geometry instanceof InstancedBufferGeometry);
  assert.equal(torches.flames.geometry.instanceCount, TORCH_FLAMES.hearthTongues.length + TORCH_FLAMES.brazierTongues.length + TORCH_FLAMES.lanternTongues.length);
  assert.equal(torches.beds.geometry.instanceCount, 2);

  let disposedFlames: number = 0;
  let disposedBeds: number = 0;
  const firstFlames = torches.flames.geometry;
  const firstBeds = torches.beds.geometry;
  const origFlameDispose = firstFlames.dispose.bind(firstFlames);
  const origBedDispose = firstBeds.dispose.bind(firstBeds);
  firstFlames.dispose = (): void => {
    disposedFlames += 1;
    origFlameDispose();
  };
  firstBeds.dispose = (): void => {
    disposedBeds += 1;
    origBedDispose();
  };

  for (let step: number = 0; step < 30; step += 1) torches.update(0.1, step * 0.1);
  assert.ok(sparks > 10, `expected lively hearth and brazier sparks, got ${sparks}`);

  const manyBraziers: FlameSite[] = Array.from({ length: 40 }, (_unused: unknown, index: number): FlameSite => ({
    point: new Vector3(index * 3, 1.26, 0),
    color: new Color('#ffa456'),
    kind: 'brazier',
    scale: 0.92,
    coal: 0.34,
    bedDrop: -0.02,
  }));
  torches.place(manyBraziers);
  assert.equal(disposedFlames, 1);
  assert.equal(disposedBeds, 1);

  sparks = 0;
  torches.update(1, 5);
  assert.ok(sparks <= TORCH_FLAMES.maxSparksPerFrame, `expected per-frame spark cap <= ${TORCH_FLAMES.maxSparksPerFrame}, got ${sparks}`);

  torches.place([]);
  assert.equal(torches.flames.visible, false);
  assert.equal(torches.beds.visible, false);
  torches.dispose();
});

void test('conditional flame sites smoothly track shown opacity on flame and bed buffers and pause sparks while hidden', (): void => {
  const scene: Scene = new Scene();
  const counts: { sparks: number } = { sparks: 0 };
  let fade: number = 0;
  const torches: TorchFlames = createTorchFlames(scene, new Color('#ff8a2e'), (_x: number, _y: number, _z: number, _color: Color, count: number, _overrides: Partial<BurstOptions>): void => {
    counts.sparks += count;
  });
  torches.place([
    { point: new Vector3(10, 1.26, 10), color: new Color('#ffae60'), kind: 'brazier', scale: 0.94, coal: 0.35, bedDrop: -0.02, shown: (): number => fade },
  ]);
  const flameVis = torches.flames.geometry.getAttribute('aVis');
  const bedVis = torches.beds.geometry.getAttribute('aVis');
  assert.equal(flameVis.getX(0), 0);
  assert.equal(bedVis.getX(0), 0);

  const readSparks = (): number => counts.sparks;
  for (let step: number = 0; step < 10; step += 1) torches.update(0.1, step * 0.1);
  assert.equal(readSparks(), 0);

  fade = 0.5;
  torches.update(0.1, 1.1);
  assert.ok(Math.abs(flameVis.getX(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(bedVis.getX(0) - 0.5) < 1e-6);

  fade = 1;
  for (let step: number = 0; step < 15; step += 1) torches.update(0.1, 1.2 + step * 0.1);
  assert.equal(flameVis.getX(0), 1);
  assert.equal(bedVis.getX(0), 1);
  assert.ok(readSparks() > 0);
  torches.dispose();
});
