import type { Color, Object3D } from 'three';
import { Group } from 'three';
import type { Vec2 } from '../../sim/math.ts';
import { guardRaised } from '../../sim/world/combat.ts';
import type { MonsterState, World, WorldEvent } from '../../sim/world/types.ts';
import type { GroundLight } from './ground-light.ts';
import { createGroundLight, GROUND_LIGHT } from './ground-light.ts';
import type { BurstOptions } from './particles.ts';
import { floorUp } from './terrain-lift.ts';

export const GUARD_SHIMMER = {
  color: '#d4e4ff',
  reach: 0.95,
  inner: 0.55,
  width: 0.4,
  wobble: 0.22,
  hollow: 0.5,
  grain: 0.72,
  glow: 0.13,
  breathe: 0.3,
  breatheRate: 2.1,
  range: 18,
  lift: GROUND_LIGHT.height + 0.035,
  shards: 16,
  shardHeight: 1.1,
  shardReach: 0.6,
  fallbackArc: 120,
  fallbackRadius: 0.6,
} as const;

export const GUARD_SHIMMERS = {
  desktop: 4,
  mobile: 2,
} as const;

const SHARDS: Partial<BurstOptions> = { speed: { min: 2.5, max: 7 }, lift: { min: 1, max: 4.5 }, life: { min: 0.25, max: 0.6 }, size: { min: 0.18, max: 0.42 }, gravity: 9, drag: 0.6 };

export interface GuardShimmerDeps {
  readonly parent: Object3D;
  readonly spray: (x: number, y: number, z: number, color: Color, count: number, overrides: Partial<BurstOptions>) => void;
  readonly colorOf: (hex: string) => Color;
  readonly most: () => number;
}

export interface GuardShimmers {
  update(dt: number, world: World): void;
  shatter(event: Extract<WorldEvent, { type: 'guarded' }>, world: World): void;
  clear(): void;
  readonly active: number;
}

interface Shimmer {
  readonly owner: number;
  readonly object: Group;
  readonly light: GroundLight;
}

function reach(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function guardedNear(world: World, most: number): MonsterState[] {
  const from: Vec2 = world.player.pos;
  return world.monsters
    .filter((monster: MonsterState): boolean => monster.alive && guardRaised(monster) && reach(monster.pos, from) <= GUARD_SHIMMER.range)
    .toSorted((a: MonsterState, b: MonsterState): number => reach(a.pos, from) - reach(b.pos, from))
    .slice(0, Math.max(0, most));
}

export function shimmerGlow(time: number, owner: number): number {
  return GUARD_SHIMMER.glow * (1 - GUARD_SHIMMER.breathe * (0.5 + 0.5 * Math.sin(time * GUARD_SHIMMER.breatheRate + owner)));
}

function shimmerFor(monster: MonsterState, color: Color): Shimmer | null {
  const guard = monster.def.guard;
  if (guard === null) return null;
  const radius: number = monster.def.radius + GUARD_SHIMMER.reach;
  const light: GroundLight = createGroundLight(color, { kind: 'round', radius, inner: radius * GUARD_SHIMMER.inner, arc: (guard.arcDegrees * Math.PI) / 180 }, { fill: 1, band: 0, width: radius * GUARD_SHIMMER.width, wobble: radius * GUARD_SHIMMER.wobble, hollow: GUARD_SHIMMER.hollow, grain: GUARD_SHIMMER.grain });
  light.mesh.rotation.z = Math.PI;
  const object: Group = new Group();
  object.add(light.mesh);
  return { owner: monster.id, object, light };
}

function follow(shimmer: Shimmer, monster: MonsterState): void {
  shimmer.object.position.set(monster.pos.x, floorUp(monster.pos.x, GUARD_SHIMMER.lift, monster.pos.z), monster.pos.z);
  shimmer.object.rotation.y = monster.facing;
}

export function createGuardShimmers(deps: GuardShimmerDeps): GuardShimmers {
  const shimmers: Map<number, Shimmer> = new Map<number, Shimmer>();
  const drop = (shimmer: Shimmer): void => {
    shimmer.light.dispose();
    shimmer.object.removeFromParent();
    shimmers.delete(shimmer.owner);
  };
  return {
    get active(): number {
      return shimmers.size;
    },
    update(dt: number, world: World): void {
      const wanted: Set<number> = new Set<number>();
      for (const monster of guardedNear(world, deps.most())) {
        wanted.add(monster.id);
        if (shimmers.has(monster.id)) continue;
        const made: Shimmer | null = shimmerFor(monster, deps.colorOf(GUARD_SHIMMER.color));
        if (made === null) continue;
        made.light.pose(0, world.time);
        deps.parent.add(made.object);
        shimmers.set(monster.id, made);
      }
      for (const shimmer of shimmers.values()) {
        const monster: MonsterState | undefined = world.monsters.find((candidate: MonsterState): boolean => candidate.id === shimmer.owner);
        if (monster !== undefined) follow(shimmer, monster);
        shimmer.light.show(wanted.has(shimmer.owner) ? shimmerGlow(world.time, shimmer.owner) : 0);
        shimmer.light.step(dt, world.time);
        if (!wanted.has(shimmer.owner) && shimmer.light.strength <= 0) drop(shimmer);
      }
    },
    shatter(event: Extract<WorldEvent, { type: 'guarded' }>, world: World): void {
      if (!event.broken || reach(event.pos, world.player.pos) > GUARD_SHIMMER.range) return;
      const monster: MonsterState | undefined = world.monsters.find((candidate: MonsterState): boolean => candidate.id === event.monsterId);
      const arc: number = (monster?.def.guard?.arcDegrees ?? GUARD_SHIMMER.fallbackArc) * (Math.PI / 180);
      const front: number = (monster?.def.radius ?? GUARD_SHIMMER.fallbackRadius) + GUARD_SHIMMER.shardReach;
      const x: number = event.pos.x - event.direction.x * front;
      const z: number = event.pos.z - event.direction.z * front;
      deps.spray(x, GUARD_SHIMMER.shardHeight, z, deps.colorOf(GUARD_SHIMMER.color), GUARD_SHIMMER.shards, { ...SHARDS, dirX: -event.direction.x, dirZ: -event.direction.z, spread: arc / 2 });
    },
    clear(): void {
      for (const shimmer of shimmers.values()) drop(shimmer);
    },
  };
}
