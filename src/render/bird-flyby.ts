import type { BirdKind, FlybyRoute } from './life-kinds.ts';
import type { Creature } from './life-motion.ts';

const FLYBY = {
  stagger: 0.62,
  speed: 1.25,
  speedVariation: 0.12,
  maxBow: 6,
  bowShare: 0.1,
  lift: 0.8,
  heightVariation: 0.75,
  flapCycle: 2.2,
  glide: 0.06,
  glideStart: 0.42,
  glideEnd: 0.78,
  bank: 0.28,
} as const;

export interface BirdFlyby {
  readonly dx: number;
  readonly dz: number;
  readonly bowX: number;
  readonly bowZ: number;
  readonly duration: number;
  readonly rest: number;
  readonly offset: number;
  age: number;
  bank: number;
  visible: boolean;
}

export function createBirdFlyby(kind: BirdKind, route: FlybyRoute, x: number, z: number, index: number, variation: number): BirdFlyby | null {
  const dx: number = route.x - x;
  const dz: number = route.z - z;
  const distance: number = Math.hypot(dx, dz);
  if (distance === 0) return null;
  const bow: number = Math.min(distance * FLYBY.bowShare, FLYBY.maxBow) / distance;
  const speed: number = kind.speed * (FLYBY.speed + variation * FLYBY.speedVariation);
  return { dx, dz, bowX: dz * bow, bowZ: -dx * bow, duration: distance / speed, rest: route.rest, offset: variation, age: -route.delay - index * FLYBY.stagger, bank: 0, visible: false };
}

export function stepBirdFlyby(bird: Creature, flight: BirdFlyby, kind: BirdKind, dt: number): void {
  flight.age += dt;
  if (flight.age >= flight.duration) flight.age -= flight.duration + flight.rest;
  flight.visible = flight.age >= 0;
  if (!flight.visible) return;

  const progress: number = flight.age / flight.duration;
  const arc: number = Math.sin(Math.PI * progress);
  const slope: number = Math.PI * Math.cos(Math.PI * progress);
  const height: number = FLYBY.lift + flight.offset * FLYBY.heightVariation;
  bird.pos.x = bird.home.x + flight.dx * progress + flight.bowX * arc;
  bird.pos.z = bird.home.z + flight.dz * progress + flight.bowZ * arc;
  bird.pos.y = bird.home.y + height * arc;
  bird.velocity.x = (flight.dx + flight.bowX * slope) / flight.duration;
  bird.velocity.z = (flight.dz + flight.bowZ * slope) / flight.duration;
  bird.velocity.y = height * slope / flight.duration;
  bird.yaw = Math.atan2(bird.velocity.x, bird.velocity.z);
  flight.bank = FLYBY.bank * arc;

  const beat: number = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (flight.age / FLYBY.flapCycle + flight.offset));
  const stroke: number = Math.min(1, Math.max(0, (beat - FLYBY.glideStart) / (FLYBY.glideEnd - FLYBY.glideStart)));
  bird.flap = FLYBY.glide + (1 - FLYBY.glide) * stroke;
  bird.phase += Math.PI * 2 * kind.flapRate * dt;
}
