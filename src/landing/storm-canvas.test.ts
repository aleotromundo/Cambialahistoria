import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmberField, seedPointerEmbers, stepEmberField, STORM_CANVAS } from './storm-canvas.ts';

function fixedRng(seed: number): () => number {
  let state: number = seed >>> 0;
  return (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

void test('ember field spawns, drifts upward, recycles expired motes, and clamps pointer seeds', (): void => {
  const rng: () => number = fixedRng(17);
  const field = createEmberField(1440, 820, 40, rng);
  assert.equal(field.particles.length, 40);

  const initialY: number = field.particles[0]?.y ?? 0;
  stepEmberField(field, 0.05, 40, rng);
  assert.ok((field.particles[0]?.y ?? 0) < initialY);

  for (let i: number = 0; i < 60; i += 1) {
    seedPointerEmbers(field, 0.5, 0.5, rng);
  }
  const seededCount: number = field.particles.length;
  assert.equal(seededCount, STORM_CANVAS.maxParticles);

  for (let i: number = 0; i < 300; i += 1) {
    stepEmberField(field, 0.05, 40, rng);
  }
  assert.equal(field.particles.length, 40);
});
