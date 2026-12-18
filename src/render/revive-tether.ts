import type { Color, Object3D } from 'three';
import { Group } from 'three';
import type { SkillDef } from '../../sim/content/types.ts';
import type { Vec2 } from '../../sim/math.ts';
import { facingOf } from '../../sim/math.ts';
import { revivable } from '../../sim/world/revive.ts';
import type { MonsterState, World } from '../../sim/world/types.ts';
import type { GroundLight } from './ground-light.ts';
import { createGroundLight, GROUND_LIGHT } from './ground-light.ts';
import { floorUp } from './terrain-lift.ts';

export const REVIVE_TETHER = {
  halfWidth: 0.2,
  width: 0.3,
  wobble: 0.14,
  hollow: 0.2,
  grain: 0.7,
  faint: 0.06,
  peak: 0.34,
  flicker: 0.18,
  flickerRate: 11,
  settle: 0.22,
  lift: GROUND_LIGHT.height + 0.03,
  most: 6,
} as const;

export interface ReviveTethers {
  start(caster: MonsterState, skill: SkillDef, world: World): void;
  update(dt: number, world: World): void;
  clear(): void;
  readonly active: number;
}

interface Tether {
  readonly caster: number;
  readonly corpse: number;
  readonly skillId: string;
  readonly object: Group;
  readonly light: GroundLight;
  shown: number;
  settling: number;
  from: number;
}

function smooth(t: number): number {
  const clamped: number = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function tetherGlow(progress: number, time: number): number {
  const rise: number = smooth(progress);
  const flicker: number = 1 - REVIVE_TETHER.flicker * (0.5 + 0.5 * Math.sin(time * REVIVE_TETHER.flickerRate));
  return (REVIVE_TETHER.faint + (REVIVE_TETHER.peak - REVIVE_TETHER.faint) * rise) * flicker;
}

export function tetherHolds(world: World, tether: Pick<Tether, 'caster' | 'corpse' | 'skillId'>): number | null {
  let caster: MonsterState | null = null;
  let corpse: MonsterState | null = null;
  for (const monster of world.monsters) {
    if (monster.id === tether.caster) caster = monster;
    if (monster.id === tether.corpse) corpse = monster;
  }
  const action = caster?.action ?? null;
  if (caster === null || corpse === null || !caster.alive || corpse.alive || corpse.revived || action === null || action.phase !== 'windup' || action.skill.id !== tether.skillId) return null;
  return action.windup > 0 ? 1 - action.timeLeft / action.windup : 1;
}

function lay(object: Group, from: Vec2, to: Vec2): void {
  object.position.set(from.x, floorUp(from.x, REVIVE_TETHER.lift, from.z), from.z);
  object.rotation.y = facingOf({ x: to.x - from.x, z: to.z - from.z });
}

export function createReviveTethers(parent: Object3D, colorOf: (hex: string) => Color): ReviveTethers {
  const tethers: Tether[] = [];
  return {
    get active(): number {
      return tethers.length;
    },
    start(caster: MonsterState, skill: SkillDef, world: World): void {
      const delivery = skill.delivery;
      if (delivery.type !== 'revive') return;
      for (const corpse of revivable(world, caster.def.faction, delivery, caster.pos)) {
        if (tethers.length >= REVIVE_TETHER.most) return;
        const length: number = Math.hypot(corpse.pos.x - caster.pos.x, corpse.pos.z - caster.pos.z);
        if (length <= 0) continue;
        const light: GroundLight = createGroundLight(colorOf(skill.vfx.color), { kind: 'lane', halfWidth: REVIVE_TETHER.halfWidth, start: 0, length }, { fill: 1, band: 0, width: REVIVE_TETHER.width, wobble: REVIVE_TETHER.wobble, hollow: REVIVE_TETHER.hollow, grain: REVIVE_TETHER.grain });
        light.mesh.rotation.z = Math.PI;
        light.pose(0, world.time);
        const object: Group = new Group();
        object.add(light.mesh);
        lay(object, caster.pos, corpse.pos);
        parent.add(object);
        tethers.push({ caster: caster.id, corpse: corpse.id, skillId: skill.id, object, light, shown: 0, settling: -1, from: 0 });
      }
    },
    update(dt: number, world: World): void {
      for (let index: number = tethers.length - 1; index >= 0; index -= 1) {
        const tether: Tether | undefined = tethers[index];
        if (tether === undefined) continue;
        const progress: number | null = tether.settling < 0 ? tetherHolds(world, tether) : null;
        if (progress === null && tether.settling < 0) {
          tether.settling = 0;
          tether.from = tether.shown;
        }
        if (tether.settling >= 0) {
          tether.settling += dt;
          tether.shown = tether.from * (1 - smooth(tether.settling / REVIVE_TETHER.settle));
        } else tether.shown = tetherGlow(progress ?? 0, world.time);
        tether.light.pose(tether.shown, world.time);
        if (tether.settling < REVIVE_TETHER.settle) continue;
        tether.light.dispose();
        tether.object.removeFromParent();
        tethers.splice(index, 1);
      }
    },
    clear(): void {
      for (const tether of tethers) {
        tether.light.dispose();
        tether.object.removeFromParent();
      }
      tethers.length = 0;
    },
  };
}
