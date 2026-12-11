import type { ReadonlyVec2, Vec2 } from '../../sim/math.ts';

export const MALJUT_AVOIDANCE = {
  radius: 1.8,
  tangent: 1.15,
  outward: 0.35,
} as const;

function unit(x: number, z: number): Vec2 {
  const length: number = Math.hypot(x, z);
  return length > 1e-6 ? { x: x / length, z: z / length } : { x: 0, z: 1 };
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function maljutStepAroundHero(current: ReadonlyVec2, target: ReadonlyVec2, hero: ReadonlyVec2, travel: number): Vec2 {
  const desired: Vec2 = unit(target.x - current.x, target.z - current.z);
  const rawX: number = current.x + desired.x * travel;
  const rawZ: number = current.z + desired.z * travel;
  const nextDistance: number = Math.hypot(rawX - hero.x, rawZ - hero.z);
  if (nextDistance >= MALJUT_AVOIDANCE.radius) return { x: rawX, z: rawZ };

  const relX: number = current.x - hero.x;
  const relZ: number = current.z - hero.z;
  const distance: number = Math.hypot(relX, relZ);
  const radial: Vec2 = distance > 1e-6 ? { x: relX / distance, z: relZ / distance } : { x: -desired.x, z: -desired.z };
  const side: number = relX * desired.z - relZ * desired.x >= 0 ? 1 : -1;
  const tangent: Vec2 = { x: -radial.z * side, z: radial.x * side };
  const penetration: number = clamp01((MALJUT_AVOIDANCE.radius - nextDistance) / MALJUT_AVOIDANCE.radius);
  const steered: Vec2 = unit(desired.x + tangent.x * penetration * MALJUT_AVOIDANCE.tangent + radial.x * penetration * MALJUT_AVOIDANCE.outward, desired.z + tangent.z * penetration * MALJUT_AVOIDANCE.tangent + radial.z * penetration * MALJUT_AVOIDANCE.outward);
  return { x: current.x + steered.x * travel, z: current.z + steered.z * travel };
}
